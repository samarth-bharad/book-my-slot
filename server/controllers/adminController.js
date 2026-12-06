import pool from '../config/db.js'

/**
 * GET /api/admin/stats
 * Real MySQL statistics for the admin dashboard.
 */
export async function getDashboardStats(req, res) {
  try {
    const [[usersStats]] = await pool.query(`
      SELECT 
        COUNT(*) as total_users,
        COUNT(CASE WHEN role = 'customer' THEN 1 END) as total_customers,
        COUNT(CASE WHEN role = 'owner' THEN 1 END) as total_owners,
        COUNT(CASE WHEN role = 'admin' THEN 1 END) as total_admins
      FROM users
    `)

    const [[ownerStats]] = await pool.query(`
      SELECT 
        COUNT(*) as total_owners,
        COUNT(CASE WHEN approval_status = 'pending' THEN 1 END) as pending_owners,
        COUNT(CASE WHEN approval_status = 'approved' THEN 1 END) as approved_owners,
        COUNT(CASE WHEN approval_status = 'rejected' THEN 1 END) as rejected_owners
      FROM turf_owners
    `)

    const [[turfStats]] = await pool.query(`
      SELECT 
        COUNT(*) as total_turfs,
        COUNT(CASE WHEN approval_status = 'pending' THEN 1 END) as pending_turfs,
        COUNT(CASE WHEN approval_status = 'approved' THEN 1 END) as approved_turfs,
        COUNT(CASE WHEN approval_status = 'rejected' THEN 1 END) as rejected_turfs,
        COUNT(CASE WHEN is_active = TRUE AND approval_status = 'approved' THEN 1 END) as active_approved_turfs
      FROM turfs
    `)

    return res.status(200).json({
      status: 'success',
      stats: {
        totalUsers: Number(usersStats.total_users || 0),
        totalCustomers: Number(usersStats.total_customers || 0),
        totalOwners: Number(ownerStats.total_owners || 0),
        pendingOwnerApprovals: Number(ownerStats.pending_owners || 0),
        approvedOwners: Number(ownerStats.approved_owners || 0),
        rejectedOwners: Number(ownerStats.rejected_owners || 0),
        totalTurfs: Number(turfStats.total_turfs || 0),
        pendingTurfApprovals: Number(turfStats.pending_turfs || 0),
        approvedTurfs: Number(turfStats.approved_turfs || 0),
        rejectedTurfs: Number(turfStats.rejected_turfs || 0),
        activeApprovedTurfs: Number(turfStats.active_approved_turfs || 0),
      },
    })
  } catch (error) {
    console.error('[getDashboardStats error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve administrative statistics.',
    })
  }
}

/**
 * GET /api/admin/owners
 * Retrieves owner registration applications with filtering and search.
 */
export async function getOwnerApplications(req, res) {
  try {
    const { status, search } = req.query
    const conditions = []
    const params = []

    if (status && status !== 'all') {
      conditions.push('o.approval_status = ?')
      params.push(status.trim().toLowerCase())
    }

    if (search && typeof search === 'string' && search.trim() !== '') {
      conditions.push(
        '(u.full_name LIKE ? OR u.email LIKE ? OR u.phone LIKE ? OR o.business_name LIKE ? OR o.business_address LIKE ?)'
      )
      const q = `%${search.trim()}%`
      params.push(q, q, q, q, q)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

    const query = `
      SELECT 
        o.id,
        o.user_id,
        o.business_name,
        o.business_address,
        o.id_proof_type,
        o.id_proof_number,
        o.id_proof_url,
        o.approval_status,
        o.rejection_reason,
        o.approved_by,
        o.approved_at,
        o.created_at,
        o.updated_at,
        u.full_name as owner_name,
        u.email as owner_email,
        u.phone as owner_phone,
        u.is_active as user_active,
        approver.full_name as approved_by_name,
        (SELECT COUNT(*) FROM turfs WHERE owner_id = o.id) as turf_count
      FROM turf_owners o
      JOIN users u ON o.user_id = u.id
      LEFT JOIN users approver ON o.approved_by = approver.id
      ${whereClause}
      ORDER BY 
        CASE WHEN o.approval_status = 'pending' THEN 0 ELSE 1 END,
        o.created_at DESC
    `

    const [owners] = await pool.query(query, params)

    return res.status(200).json({
      status: 'success',
      count: owners.length,
      owners,
    })
  } catch (error) {
    console.error('[getOwnerApplications error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve owner applications.',
    })
  }
}

/**
 * PATCH /api/admin/owners/:id/status
 * Approves or rejects a turf owner application.
 */
export async function updateOwnerStatus(req, res) {
  try {
    const ownerId = Number(req.params.id)
    const { status, rejection_reason } = req.body

    if (!ownerId || isNaN(ownerId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid turf owner ID.',
      })
    }

    const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : ''
    if (normalizedStatus !== 'approved' && normalizedStatus !== 'rejected') {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status. Status must be either "approved" or "rejected".',
      })
    }

    // Check if owner application exists
    const [existing] = await pool.query(
      `SELECT o.*, u.full_name, u.email FROM turf_owners o JOIN users u ON o.user_id = u.id WHERE o.id = ?`,
      [ownerId]
    )

    if (existing.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf owner record not found.',
      })
    }

    const adminId = req.user.id
    const reason = normalizedStatus === 'rejected' ? (rejection_reason ? String(rejection_reason).trim() : 'Application does not meet platform criteria.') : null

    if (normalizedStatus === 'approved') {
      await pool.query(
        `UPDATE turf_owners SET 
           approval_status = 'approved',
           approved_by = ?,
           approved_at = NOW(),
           rejection_reason = NULL,
           updated_at = NOW()
         WHERE id = ?`,
        [adminId, ownerId]
      )
    } else {
      await pool.query(
        `UPDATE turf_owners SET 
           approval_status = 'rejected',
           approved_by = ?,
           approved_at = NULL,
           rejection_reason = ?,
           updated_at = NOW()
         WHERE id = ?`,
        [adminId, reason, ownerId]
      )
    }

    return res.status(200).json({
      status: 'success',
      message: `Turf owner application ${normalizedStatus} successfully.`,
      owner: {
        id: ownerId,
        business_name: existing[0].business_name,
        approval_status: normalizedStatus,
        rejection_reason: reason,
        approved_by: adminId,
      },
    })
  } catch (error) {
    console.error('[updateOwnerStatus error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update owner approval status.',
    })
  }
}

/**
 * GET /api/admin/turfs
 * Retrieves all submitted turf listings with owner details and cover images.
 */
export async function getTurfApplications(req, res) {
  try {
    const { status, search } = req.query
    const conditions = []
    const params = []

    if (status && status !== 'all') {
      conditions.push('t.approval_status = ?')
      params.push(status.trim().toLowerCase())
    }

    if (search && typeof search === 'string' && search.trim() !== '') {
      conditions.push(
        '(t.name LIKE ? OR t.city LIKE ? OR t.address LIKE ? OR o.business_name LIKE ? OR u.full_name LIKE ?)'
      )
      const q = `%${search.trim()}%`
      params.push(q, q, q, q, q)
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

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
        t.rules,
        t.approval_status,
        t.rejection_reason,
        t.is_active,
        t.created_at,
        t.updated_at,
        o.business_name as owner_business_name,
        u.full_name as owner_name,
        u.email as owner_email,
        u.phone as owner_phone,
        (
          SELECT image_url 
          FROM turf_images 
          WHERE turf_id = t.id 
          ORDER BY is_cover DESC, display_order ASC, id ASC 
          LIMIT 1
        ) as cover_image
      FROM turfs t
      JOIN turf_owners o ON t.owner_id = o.id
      JOIN users u ON o.user_id = u.id
      ${whereClause}
      ORDER BY 
        CASE WHEN t.approval_status = 'pending' THEN 0 ELSE 1 END,
        t.created_at DESC
    `

    const [turfs] = await pool.query(query, params)

    // Also fetch all images for these turfs if any
    const turfIds = turfs.map((t) => t.id)
    let imagesByTurf = {}
    if (turfIds.length > 0) {
      const placeholders = turfIds.map(() => '?').join(',')
      const [images] = await pool.query(
        `SELECT id, turf_id, image_url, caption, is_cover 
         FROM turf_images 
         WHERE turf_id IN (${placeholders})
         ORDER BY is_cover DESC, display_order ASC`,
        turfIds
      )
      images.forEach((img) => {
        if (!imagesByTurf[img.turf_id]) imagesByTurf[img.turf_id] = []
        imagesByTurf[img.turf_id].push(img)
      })
    }

    const turfsWithImages = turfs.map((t) => ({
      ...t,
      images: imagesByTurf[t.id] || [],
    }))

    return res.status(200).json({
      status: 'success',
      count: turfsWithImages.length,
      turfs: turfsWithImages,
    })
  } catch (error) {
    console.error('[getTurfApplications error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve turf listings.',
    })
  }
}

/**
 * PATCH /api/admin/turfs/:id/status
 * Approves or rejects a turf listing.
 */
export async function updateTurfStatus(req, res) {
  try {
    const turfId = Number(req.params.id)
    const { status, rejection_reason } = req.body

    if (!turfId || isNaN(turfId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid turf ID.',
      })
    }

    const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : ''
    if (normalizedStatus !== 'approved' && normalizedStatus !== 'rejected') {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid status. Status must be either "approved" or "rejected".',
      })
    }

    // Check if turf exists
    const [existing] = await pool.query('SELECT id, name, approval_status FROM turfs WHERE id = ?', [turfId])
    if (existing.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf listing not found.',
      })
    }

    const reason = normalizedStatus === 'rejected' ? (rejection_reason ? String(rejection_reason).trim() : 'Listing does not comply with guidelines.') : null

    if (normalizedStatus === 'approved') {
      await pool.query(
        `UPDATE turfs SET 
           approval_status = 'approved',
           rejection_reason = NULL,
           updated_at = NOW()
         WHERE id = ?`,
        [turfId]
      )
    } else {
      await pool.query(
        `UPDATE turfs SET 
           approval_status = 'rejected',
           rejection_reason = ?,
           updated_at = NOW()
         WHERE id = ?`,
        [reason, turfId]
      )
    }

    return res.status(200).json({
      status: 'success',
      message: `Turf listing ${normalizedStatus} successfully.`,
      turf: {
        id: turfId,
        name: existing[0].name,
        approval_status: normalizedStatus,
        rejection_reason: reason,
      },
    })
  } catch (error) {
    console.error('[updateTurfStatus error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update turf status.',
    })
  }
}
