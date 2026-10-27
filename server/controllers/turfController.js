import pool from '../config/db.js'

/**
 * Helper: Generates a URL-friendly slug from turf name and city.
 */
function generateSlug(name, city) {
  const base = `${name}-${city}`
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')

  const uniqueSuffix = Math.floor(1000 + Math.random() * 9000)
  return `${base}-${uniqueSuffix}`
}

/**
 * GET /api/turfs
 * Public endpoint: Lists all approved and active turfs with optional filtering.
 * Filters: city, sport, minPrice, maxPrice, search, sort
 */
export async function getAllTurfs(req, res) {
  try {
    const { city, sport, minPrice, maxPrice, search, sort } = req.query

    // Base conditions: only approved and active turfs are shown publicly
    const conditions = ['t.approval_status = "approved"', 't.is_active = TRUE']
    const params = []

    // 1. City Filter (Case-insensitive)
    if (city && typeof city === 'string' && city.trim() !== '' && city.toLowerCase() !== 'all') {
      conditions.push('LOWER(t.city) = LOWER(?)')
      params.push(city.trim())
    }

    // 2. Sport Filter (Search inside comma-separated sports_supported)
    if (sport && typeof sport === 'string' && sport.trim() !== '' && sport.toLowerCase() !== 'all') {
      conditions.push('LOWER(t.sports_supported) LIKE LOWER(?)')
      params.push(`%${sport.trim()}%`)
    }

    // 3. Price Range Filters
    if (minPrice && !isNaN(Number(minPrice))) {
      conditions.push('t.price_per_hour >= ?')
      params.push(Number(minPrice))
    }

    if (maxPrice && !isNaN(Number(maxPrice))) {
      conditions.push('t.price_per_hour <= ?')
      params.push(Number(maxPrice))
    }

    // 4. Keyword Search (Name, address, city, description)
    if (search && typeof search === 'string' && search.trim() !== '') {
      conditions.push('(t.name LIKE ? OR t.address LIKE ? OR t.city LIKE ? OR t.description LIKE ?)')
      const searchParam = `%${search.trim()}%`
      params.push(searchParam, searchParam, searchParam, searchParam)
    }

    // 5. Sorting
    let orderBy = 't.created_at DESC'
    if (sort === 'price_asc') {
      orderBy = 't.price_per_hour ASC'
    } else if (sort === 'price_desc') {
      orderBy = 't.price_per_hour DESC'
    } else if (sort === 'name_asc') {
      orderBy = 't.name ASC'
    }

    const whereClause = conditions.join(' AND ')

    // Query turfs with cover image and owner business name
    const query = `
      SELECT 
        t.id,
        t.owner_id,
        t.name,
        t.slug,
        t.description,
        t.address,
        t.city,
        t.state,
        t.pincode,
        t.latitude,
        t.longitude,
        t.sports_supported,
        t.price_per_hour,
        t.opening_time,
        t.closing_time,
        t.slot_duration_minutes,
        t.amenities,
        t.approval_status,
        t.is_active,
        t.created_at,
        o.business_name as owner_business_name,
        (
          SELECT image_url 
          FROM turf_images 
          WHERE turf_id = t.id 
          ORDER BY is_cover DESC, display_order ASC, id ASC 
          LIMIT 1
        ) as cover_image
      FROM turfs t
      JOIN turf_owners o ON t.owner_id = o.id
      WHERE ${whereClause}
      ORDER BY ${orderBy}
    `

    const [turfs] = await pool.query(query, params)

    return res.status(200).json({
      status: 'success',
      count: turfs.length,
      turfs,
    })
  } catch (error) {
    console.error('[getAllTurfs error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve turf listings.',
    })
  }
}

/**
 * GET /api/turfs/:id
 * Public for approved turfs; also accessible by the turf's owner or admin if pending.
 */
export async function getTurfById(req, res) {
  try {
    const turfId = Number(req.params.id)
    if (!turfId || isNaN(turfId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid turf ID provided.',
      })
    }

    // Query turf details
    const [turfs] = await pool.query(
      `SELECT 
         t.*,
         o.user_id as owner_user_id,
         o.business_name as owner_business_name,
         u.full_name as owner_name,
         u.email as owner_email,
         u.phone as owner_phone
       FROM turfs t
       JOIN turf_owners o ON t.owner_id = o.id
       JOIN users u ON o.user_id = u.id
       WHERE t.id = ?`,
      [turfId]
    )

    if (turfs.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf not found.',
      })
    }

    const turf = turfs[0]

    // If turf is not approved or inactive, only the owner or an admin may view it
    if (turf.approval_status !== 'approved' || !turf.is_active) {
      const isOwner = req.user && req.user.id === turf.owner_user_id
      const isAdmin = req.user && req.user.role === 'admin'

      if (!isOwner && !isAdmin) {
        return res.status(404).json({
          status: 'error',
          message: 'Turf listing is currently pending approval or inactive.',
        })
      }
    }

    // Query all photos for this turf
    const [images] = await pool.query(
      `SELECT id, image_url, caption, is_cover, display_order, created_at
       FROM turf_images
       WHERE turf_id = ?
       ORDER BY is_cover DESC, display_order ASC, id ASC`,
      [turfId]
    )

    // Sanitize owner details for public view
    const sanitizedTurf = {
      ...turf,
      images,
      owner: {
        business_name: turf.owner_business_name,
        contact_name: turf.owner_name,
        phone: turf.owner_phone,
      },
    }

    // Remove private user IDs from public response
    delete sanitizedTurf.owner_user_id
    delete sanitizedTurf.owner_email
    delete sanitizedTurf.owner_name
    delete sanitizedTurf.owner_phone

    return res.status(200).json({
      status: 'success',
      turf: sanitizedTurf,
    })
  } catch (error) {
    console.error('[getTurfById error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve turf details.',
    })
  }
}

/**
 * POST /api/turfs
 * Protected (Turf Owner): Creates a new turf listing.
 * Automatically marks as pending approval.
 */
export async function createTurf(req, res) {
  const connection = await pool.getConnection()
  try {
    const userId = req.user.id

    // 1. Get owner profile for logged in user
    const [owners] = await connection.query(
      'SELECT id, approval_status FROM turf_owners WHERE user_id = ?',
      [userId]
    )

    if (owners.length === 0) {
      return res.status(403).json({
        status: 'error',
        message: 'No turf owner profile found. Please register as a turf owner.',
      })
    }

    const ownerId = owners[0].id

    // 2. Validate Inputs
    let {
      name,
      description,
      address,
      city,
      state,
      pincode,
      latitude,
      longitude,
      sports_supported,
      price_per_hour,
      opening_time,
      closing_time,
      slot_duration_minutes,
      amenities,
      rules,
      images,
    } = req.body

    name = typeof name === 'string' ? name.trim() : ''
    address = typeof address === 'string' ? address.trim() : ''
    city = typeof city === 'string' ? city.trim() : ''
    state = typeof state === 'string' ? state.trim() : ''
    pincode = typeof pincode === 'string' ? pincode.trim() : ''
    price_per_hour = Number(price_per_hour)
    slot_duration_minutes = Number(slot_duration_minutes) || 60

    if (!name || name.length < 2) {
      return res.status(400).json({
        status: 'error',
        message: 'Turf name is required (minimum 2 characters).',
      })
    }

    if (!address || !city || !state || !pincode) {
      return res.status(400).json({
        status: 'error',
        message: 'Complete location information (address, city, state, pincode) is required.',
      })
    }

    const lat = Number(latitude)
    const lng = Number(longitude)
    if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({
        status: 'error',
        message: 'Valid GPS latitude (-90 to 90) and longitude (-180 to 180) are required for map placement.',
      })
    }

    // Format sports_supported
    let sportsStr = ''
    if (Array.isArray(sports_supported)) {
      sportsStr = sports_supported.join(', ')
    } else if (typeof sports_supported === 'string') {
      sportsStr = sports_supported.trim()
    }

    if (!sportsStr) {
      return res.status(400).json({
        status: 'error',
        message: 'At least one supported sport (e.g. Football, Cricket) is required.',
      })
    }

    if (isNaN(price_per_hour) || price_per_hour <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'A valid hourly rental price greater than 0 is required.',
      })
    }

    const openTime = opening_time ? opening_time.trim() : '06:00:00'
    const closeTime = closing_time ? closing_time.trim() : '23:00:00'
    const slug = generateSlug(name, city)

    // Format amenities string
    let amenitiesStr = ''
    if (Array.isArray(amenities)) {
      amenitiesStr = amenities.join(', ')
    } else if (typeof amenities === 'string') {
      amenitiesStr = amenities.trim()
    }

    // 3. Insert Turf inside transaction
    await connection.beginTransaction()

    const [turfResult] = await connection.query(
      `INSERT INTO turfs (
         owner_id, name, slug, description, address, city, state, pincode,
         latitude, longitude, sports_supported, price_per_hour,
         opening_time, closing_time, slot_duration_minutes, amenities, rules,
         approval_status, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', TRUE)`,
      [
        ownerId,
        name,
        slug,
        description || null,
        address,
        city,
        state,
        pincode,
        lat,
        lng,
        sportsStr,
        price_per_hour,
        openTime,
        closeTime,
        slot_duration_minutes,
        amenitiesStr || null,
        rules || null,
      ]
    )

    const turfId = turfResult.insertId

    // 4. Insert Images if provided
    if (Array.isArray(images) && images.length > 0) {
      for (let i = 0; i < images.length; i++) {
        const img = images[i]
        const imgUrl = typeof img === 'string' ? img.trim() : img.url ? img.url.trim() : ''
        if (imgUrl) {
          const isCover = i === 0 || Boolean(img.is_cover)
          await connection.query(
            `INSERT INTO turf_images (turf_id, image_url, caption, is_cover, display_order)
             VALUES (?, ?, ?, ?, ?)`,
            [turfId, imgUrl, img.caption || null, isCover, i]
          )
        }
      }
    }

    await connection.commit()

    return res.status(201).json({
      status: 'success',
      message: 'Turf listing created successfully! Your listing has been submitted for administrator approval.',
      turf: {
        id: turfId,
        name,
        slug,
        city,
        sports_supported: sportsStr,
        price_per_hour,
        approval_status: 'pending',
        is_active: true,
      },
    })
  } catch (error) {
    await connection.rollback()
    console.error('[createTurf error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create turf listing. Please check input data.',
    })
  } finally {
    connection.release()
  }
}

/**
 * PUT /api/turfs/:id
 * Protected (Turf Owner / Admin): Updates an existing turf listing.
 */
export async function updateTurf(req, res) {
  const connection = await pool.getConnection()
  try {
    const turfId = Number(req.params.id)
    if (!turfId || isNaN(turfId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid turf ID.',
      })
    }

    // 1. Verify turf exists and fetch owner
    const [existing] = await connection.query(
      `SELECT t.*, o.user_id as owner_user_id
       FROM turfs t
       JOIN turf_owners o ON t.owner_id = o.id
       WHERE t.id = ?`,
      [turfId]
    )

    if (existing.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf not found.',
      })
    }

    const currentTurf = existing[0]

    // 2. Ownership verification: Only turf owner or admin can update
    const isOwner = req.user.id === currentTurf.owner_user_id
    const isAdmin = req.user.role === 'admin'

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        status: 'error',
        message: 'Unauthorized. You can only edit turfs that you own.',
      })
    }

    // 3. Extract and sanitize fields
    const {
      name,
      description,
      address,
      city,
      state,
      pincode,
      latitude,
      longitude,
      sports_supported,
      price_per_hour,
      opening_time,
      closing_time,
      amenities,
      rules,
      is_active,
    } = req.body

    const updatedName = name ? name.trim() : currentTurf.name
    const updatedDesc = description !== undefined ? description : currentTurf.description
    const updatedAddress = address ? address.trim() : currentTurf.address
    const updatedCity = city ? city.trim() : currentTurf.city
    const updatedState = state ? state.trim() : currentTurf.state
    const updatedPincode = pincode ? pincode.trim() : currentTurf.pincode
    const updatedLat = latitude !== undefined ? Number(latitude) : currentTurf.latitude
    const updatedLng = longitude !== undefined ? Number(longitude) : currentTurf.longitude
    const updatedPrice = price_per_hour !== undefined ? Number(price_per_hour) : currentTurf.price_per_hour
    const updatedOpen = opening_time ? opening_time.trim() : currentTurf.opening_time
    const updatedClose = closing_time ? closing_time.trim() : currentTurf.closing_time
    const updatedActive = is_active !== undefined ? Boolean(is_active) : currentTurf.is_active

    let sportsStr = currentTurf.sports_supported
    if (Array.isArray(sports_supported)) {
      sportsStr = sports_supported.join(', ')
    } else if (typeof sports_supported === 'string') {
      sportsStr = sports_supported.trim()
    }

    let amenitiesStr = currentTurf.amenities
    if (Array.isArray(amenities)) {
      amenitiesStr = amenities.join(', ')
    } else if (typeof amenities === 'string') {
      amenitiesStr = amenities.trim()
    }

    // 4. Update Turf
    await connection.query(
      `UPDATE turfs SET
         name = ?,
         description = ?,
         address = ?,
         city = ?,
         state = ?,
         pincode = ?,
         latitude = ?,
         longitude = ?,
         sports_supported = ?,
         price_per_hour = ?,
         opening_time = ?,
         closing_time = ?,
         amenities = ?,
         rules = ?,
         is_active = ?,
         updated_at = NOW()
       WHERE id = ?`,
      [
        updatedName,
        updatedDesc,
        updatedAddress,
        updatedCity,
        updatedState,
        updatedPincode,
        updatedLat,
        updatedLng,
        sportsStr,
        updatedPrice,
        updatedOpen,
        updatedClose,
        amenitiesStr,
        rules !== undefined ? rules : currentTurf.rules,
        updatedActive,
        turfId,
      ]
    )

    return res.status(200).json({
      status: 'success',
      message: 'Turf listing updated successfully.',
      turf: {
        id: turfId,
        name: updatedName,
        city: updatedCity,
        sports_supported: sportsStr,
        price_per_hour: updatedPrice,
        is_active: updatedActive,
      },
    })
  } catch (error) {
    console.error('[updateTurf error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update turf listing.',
    })
  } finally {
    connection.release()
  }
}

/**
 * GET /api/turfs/owner/my-turfs
 * Protected (Turf Owner): Lists all turfs owned by the authenticated owner.
 * Returns pending, approved, and rejected turfs for owner tracking.
 */
export async function getMyTurfs(req, res) {
  try {
    const userId = req.user.id

    const [owners] = await pool.query(
      'SELECT id FROM turf_owners WHERE user_id = ?',
      [userId]
    )

    if (owners.length === 0) {
      return res.status(403).json({
        status: 'error',
        message: 'No turf owner profile found.',
      })
    }

    const ownerId = owners[0].id

    const [turfs] = await pool.query(
      `SELECT 
         t.*,
         (
           SELECT image_url 
           FROM turf_images 
           WHERE turf_id = t.id 
           ORDER BY is_cover DESC, display_order ASC, id ASC 
           LIMIT 1
         ) as cover_image
       FROM turfs t
       WHERE t.owner_id = ?
       ORDER BY t.created_at DESC`,
      [ownerId]
    )

    return res.status(200).json({
      status: 'success',
      count: turfs.length,
      turfs,
    })
  } catch (error) {
    console.error('[getMyTurfs error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve owner turfs.',
    })
  }
}
