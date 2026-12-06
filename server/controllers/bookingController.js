import pool from '../config/db.js'

/**
 * Helper: Converts 'HH:mm' or 'HH:mm:ss' string to minutes from midnight
 */
function timeToMinutes(timeStr) {
  if (!timeStr) return 0
  const [h, m] = timeStr.split(':').map(Number)
  return h * 60 + (m || 0)
}

/**
 * Helper: Converts total minutes from midnight into 'HH:mm:ss'
 */
function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:00`
}

/**
 * Helper: Formats 'HH:mm:ss' to human readable 12-hour format e.g. '06:00 AM'
 */
function formatTime12Hour(timeStr) {
  if (!timeStr) return ''
  const [hStr, mStr] = timeStr.split(':')
  let hours = parseInt(hStr, 10)
  const minutes = mStr || '00'
  const ampm = hours >= 12 ? 'PM' : 'AM'
  hours = hours % 12 || 12
  return `${String(hours).padStart(2, '0')}:${minutes} ${ampm}`
}

/**
 * Helper: Returns today's date formatted as 'YYYY-MM-DD' in local timezone
 */
function getTodayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * Helper: Returns current time in minutes from midnight in local timezone
 */
function getCurrentMinutes() {
  const now = new Date()
  return now.getHours() * 60 + now.getMinutes()
}

/**
 * Helper: Generates unique, readable booking code e.g. BMS-20261119-A3F9
 */
function generateBookingCode(dateStr) {
  const cleanDate = (dateStr || getTodayString()).replace(/-/g, '')
  const randomSuffix = Math.random().toString(36).substring(2, 6).toUpperCase()
  return `BMS-${cleanDate}-${randomSuffix}`
}

/**
 * GET /api/turfs/:id/slots?date=YYYY-MM-DD
 * Public / Authenticated: Generates and returns available slots for a given turf and date.
 */
export async function getTurfSlots(req, res) {
  try {
    const turfId = Number(req.params.id)
    const { date } = req.query

    if (!turfId || isNaN(turfId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid turf ID.',
      })
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        status: 'error',
        message: 'A valid date parameter in YYYY-MM-DD format is required.',
      })
    }

    // 1. Fetch turf schedule details
    const [turfs] = await pool.query(
      `SELECT id, name, price_per_hour, opening_time, closing_time, 
              slot_duration_minutes, approval_status, is_active
       FROM turfs 
       WHERE id = ?`,
      [turfId]
    )

    if (turfs.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf not found.',
      })
    }

    const turf = turfs[0]

    // Verify turf is approved and active
    if (turf.approval_status !== 'approved' || !turf.is_active) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf is currently unavailable for bookings.',
      })
    }

    const todayStr = getTodayString()
    const isPastDate = date < todayStr
    const isToday = date === todayStr
    const currentMins = getCurrentMinutes()

    // 2. Fetch existing slot records in turf_slots for this date
    const [existingSlots] = await pool.query(
      `SELECT id, start_time, end_time, price, status, hold_expires_at, locked_by_user_id
       FROM turf_slots
       WHERE turf_id = ? AND slot_date = ?`,
      [turfId, date]
    )

    // Map existing slots by start_time (HH:mm)
    const slotMap = new Map()
    for (const slot of existingSlots) {
      const timeKey = slot.start_time.slice(0, 5)
      slotMap.set(timeKey, slot)
    }

    // 3. Generate slots between opening_time and closing_time
    const openMins = timeToMinutes(turf.opening_time || '06:00:00')
    const closeMins = timeToMinutes(turf.closing_time || '23:00:00')
    const duration = Number(turf.slot_duration_minutes) || 60
    const pricePerSlot = Number(((turf.price_per_hour * duration) / 60).toFixed(2))

    const generatedSlots = []
    let curr = openMins

    while (curr + duration <= closeMins) {
      const startTimeSql = minutesToTime(curr)
      const endTimeSql = minutesToTime(curr + duration)
      const timeKey = startTimeSql.slice(0, 5)

      let isAvailable = true
      let status = 'available'
      let existingRecord = slotMap.get(timeKey)

      if (isPastDate) {
        isAvailable = false
        status = 'past'
      } else if (isToday && curr <= currentMins) {
        // Slot has already started or passed today
        isAvailable = false
        status = 'past'
      } else if (existingRecord) {
        const isHoldActive =
          existingRecord.status === 'hold' &&
          existingRecord.hold_expires_at &&
          new Date(existingRecord.hold_expires_at) > new Date()

        if (existingRecord.status === 'booked') {
          isAvailable = false
          status = 'booked'
        } else if (existingRecord.status === 'maintenance') {
          isAvailable = false
          status = 'maintenance'
        } else if (isHoldActive) {
          isAvailable = false
          status = 'hold'
        }
      }

      generatedSlots.push({
        slot_id: existingRecord ? existingRecord.id : null,
        start_time: startTimeSql,
        end_time: endTimeSql,
        start_time_formatted: formatTime12Hour(startTimeSql),
        end_time_formatted: formatTime12Hour(endTimeSql),
        duration_minutes: duration,
        price: pricePerSlot,
        is_available: isAvailable,
        status,
      })

      curr += duration
    }

    return res.status(200).json({
      status: 'success',
      date,
      turf: {
        id: turf.id,
        name: turf.name,
        price_per_hour: Number(turf.price_per_hour),
        slot_duration_minutes: duration,
        price_per_slot: pricePerSlot,
      },
      slots: generatedSlots,
    })
  } catch (error) {
    console.error('[getTurfSlots error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve available slots for the selected date.',
    })
  }
}

/**
 * POST /api/bookings
 * Protected (Customer only): Creates a new turf slot reservation with transaction & double-booking prevention.
 */
export async function createBooking(req, res) {
  const connection = await pool.getConnection()
  try {
    const user = req.user

    // 1. Role verification: Only customers can book
    if (user.role !== 'customer') {
      return res.status(403).json({
        status: 'error',
        message: 'Only customer accounts can book slots. Please sign in as a customer.',
      })
    }

    let { turf_id, date, start_time, end_time } = req.body

    turf_id = Number(turf_id)
    date = typeof date === 'string' ? date.trim() : ''
    start_time = typeof start_time === 'string' ? start_time.trim() : ''

    if (!turf_id || isNaN(turf_id)) {
      return res.status(400).json({
        status: 'error',
        message: 'A valid turf ID is required.',
      })
    }

    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return res.status(400).json({
        status: 'error',
        message: 'A valid booking date in YYYY-MM-DD format is required.',
      })
    }

    if (!start_time) {
      return res.status(400).json({
        status: 'error',
        message: 'A valid start time is required.',
      })
    }

    // Normalize start_time to HH:mm:ss
    const startMins = timeToMinutes(start_time)
    const startTimeSql = minutesToTime(startMins)

    // 2. Validate turf existence and status
    const [turfs] = await connection.query(
      `SELECT id, name, price_per_hour, opening_time, closing_time, 
              slot_duration_minutes, approval_status, is_active
       FROM turfs 
       WHERE id = ?`,
      [turf_id]
    )

    if (turfs.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Turf not found.',
      })
    }

    const turf = turfs[0]

    if (turf.approval_status !== 'approved' || !turf.is_active) {
      return res.status(400).json({
        status: 'error',
        message: 'This turf is not currently approved or active for bookings.',
      })
    }

    // 3. Validate timing against past date / past time
    const todayStr = getTodayString()
    if (date < todayStr) {
      return res.status(400).json({
        status: 'error',
        message: 'Cannot book slots for past dates.',
      })
    }

    const currentMins = getCurrentMinutes()
    if (date === todayStr && startMins <= currentMins) {
      return res.status(400).json({
        status: 'error',
        message: 'Cannot book a time slot that has already started or passed.',
      })
    }

    // 4. Validate schedule boundaries
    const openMins = timeToMinutes(turf.opening_time || '06:00:00')
    const closeMins = timeToMinutes(turf.closing_time || '23:00:00')
    const duration = Number(turf.slot_duration_minutes) || 60
    const endMins = startMins + duration

    if (startMins < openMins || endMins > closeMins) {
      return res.status(400).json({
        status: 'error',
        message: `Selected slot falls outside the operating hours (${turf.opening_time.slice(0, 5)} - ${turf.closing_time.slice(0, 5)}).`,
      })
    }

    const endTimeSql = minutesToTime(endMins)
    const hourlyRate = Number(turf.price_per_hour)
    const totalAmount = Number(((hourlyRate * duration) / 60).toFixed(2))

    // 5. BEGIN TRANSACTION with Pessimistic Locking to Prevent Double-Booking
    await connection.beginTransaction()

    // Step A: Ensure slot record exists in turf_slots (idempotent upsert)
    await connection.query(
      `INSERT INTO turf_slots (turf_id, slot_date, start_time, end_time, price, status)
       VALUES (?, ?, ?, ?, ?, 'available')
       ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
      [turf_id, date, startTimeSql, endTimeSql, totalAmount]
    )

    // Step B: Acquire row lock on the specific slot
    const [slotRows] = await connection.query(
      `SELECT id, status, hold_expires_at, locked_by_user_id
       FROM turf_slots
       WHERE turf_id = ? AND slot_date = ? AND start_time = ?
       FOR UPDATE`,
      [turf_id, date, startTimeSql]
    )

    if (slotRows.length === 0) {
      await connection.rollback()
      return res.status(500).json({
        status: 'error',
        message: 'Failed to lock slot for reservation.',
      })
    }

    const slot = slotRows[0]
    const isHoldActive =
      slot.status === 'hold' &&
      slot.hold_expires_at &&
      new Date(slot.hold_expires_at) > new Date()

    if (slot.status === 'booked' || slot.status === 'maintenance' || isHoldActive) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message:
          'This time slot has already been booked or held by another customer. Please choose another slot.',
      })
    }

    // Step C: Double check overlapping active bookings in bookings table
    const [existingBookings] = await connection.query(
      `SELECT id FROM bookings
       WHERE turf_id = ? AND booking_date = ? AND start_time = ?
         AND booking_status IN ('pending', 'confirmed')
       FOR UPDATE`,
      [turf_id, date, startTimeSql]
    )

    if (existingBookings.length > 0) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message:
          'This slot is already booked. Double-booking prevented by system constraints.',
      })
    }

    // Step D: Update turf_slots status to 'booked'
    await connection.query(
      `UPDATE turf_slots 
       SET status = 'booked', locked_by_user_id = ?, updated_at = NOW() 
       WHERE id = ?`,
      [user.id, slot.id]
    )

    // Step E: Generate human-readable booking code
    const bookingCode = generateBookingCode(date)

    // Step F: Insert new booking record
    const [bookingResult] = await connection.query(
      `INSERT INTO bookings (
         booking_code, user_id, turf_id, slot_id, booking_date, start_time, end_time,
         hourly_rate, total_amount, booking_status
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        bookingCode,
        user.id,
        turf_id,
        slot.id,
        date,
        startTimeSql,
        endTimeSql,
        hourlyRate,
        totalAmount,
      ]
    )

    // Commit Transaction
    await connection.commit()

    return res.status(201).json({
      status: 'success',
      message: 'Slot booked successfully! Your reservation is recorded.',
      booking: {
        id: bookingResult.insertId,
        booking_code: bookingCode,
        turf_id,
        turf_name: turf.name,
        booking_date: date,
        start_time: startTimeSql,
        end_time: endTimeSql,
        start_time_formatted: formatTime12Hour(startTimeSql),
        end_time_formatted: formatTime12Hour(endTimeSql),
        duration_minutes: duration,
        hourly_rate: hourlyRate,
        total_amount: totalAmount,
        booking_status: 'pending',
      },
    })
  } catch (error) {
    await connection.rollback()
    console.error('[createBooking error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to create booking due to a server error. Please try again.',
    })
  } finally {
    connection.release()
  }
}

/**
 * GET /api/bookings/my-bookings
 * Protected (Customer only): Lists booking history for the logged in customer.
 */
export async function getMyBookings(req, res) {
  try {
    const userId = req.user.id

    const [bookings] = await pool.query(
      `SELECT 
         b.id,
         b.booking_code,
         DATE_FORMAT(b.booking_date, '%Y-%m-%d') as booking_date,
         b.start_time,
         b.end_time,
         b.hourly_rate,
         b.total_amount,
         b.booking_status,
         b.created_at,
         t.id as turf_id,
         t.name as turf_name,
         t.city as turf_city,
         t.address as turf_address,
         t.slot_duration_minutes,
         (
           SELECT image_url 
           FROM turf_images 
           WHERE turf_id = t.id 
           ORDER BY is_cover DESC, display_order ASC, id ASC 
           LIMIT 1
         ) as turf_cover_image
       FROM bookings b
       JOIN turfs t ON b.turf_id = t.id
       WHERE b.user_id = ?
       ORDER BY b.booking_date DESC, b.start_time DESC`,
      [userId]
    )

    const formattedBookings = bookings.map((b) => ({
      ...b,
      start_time_formatted: formatTime12Hour(b.start_time),
      end_time_formatted: formatTime12Hour(b.end_time),
      total_amount: Number(b.total_amount),
      hourly_rate: Number(b.hourly_rate),
    }))

    return res.status(200).json({
      status: 'success',
      count: formattedBookings.length,
      bookings: formattedBookings,
    })
  } catch (error) {
    console.error('[getMyBookings error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve booking history.',
    })
  }
}

/**
 * GET /api/bookings/:id
 * Protected: Retrieves details of a specific booking.
 */
export async function getBookingById(req, res) {
  try {
    const bookingId = Number(req.params.id)
    if (!bookingId || isNaN(bookingId)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    const [bookings] = await pool.query(
      `SELECT 
         b.*,
         DATE_FORMAT(b.booking_date, '%Y-%m-%d') as booking_date_str,
         t.name as turf_name,
         t.city as turf_city,
         t.address as turf_address,
         t.sports_supported,
         u.full_name as customer_name,
         u.email as customer_email,
         u.phone as customer_phone
       FROM bookings b
       JOIN turfs t ON b.turf_id = t.id
       JOIN users u ON b.user_id = u.id
       WHERE b.id = ?`,
      [bookingId]
    )

    if (bookings.length === 0) {
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    // Authorization: User must be booking customer, turf owner, or admin
    const isOwner = req.user.id === booking.user_id
    const isAdmin = req.user.role === 'admin'

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        status: 'error',
        message: 'Unauthorized. You cannot view bookings of other users.',
      })
    }

    return res.status(200).json({
      status: 'success',
      booking: {
        ...booking,
        booking_date: booking.booking_date_str,
        start_time_formatted: formatTime12Hour(booking.start_time),
        end_time_formatted: formatTime12Hour(booking.end_time),
        total_amount: Number(booking.total_amount),
        hourly_rate: Number(booking.hourly_rate),
      },
    })
  } catch (error) {
    console.error('[getBookingById error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve booking details.',
    })
  }
}

/**
 * GET /api/bookings/owner/my-turf-bookings
 * Protected (Turf Owner): Lists all bookings for turfs owned by the authenticated owner.
 */
export async function getOwnerBookings(req, res) {
  try {
    const userId = req.user.id

    // Find turf owner profile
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

    const [bookings] = await pool.query(
      `SELECT 
         b.id,
         b.booking_code,
         DATE_FORMAT(b.booking_date, '%Y-%m-%d') as booking_date,
         b.start_time,
         b.end_time,
         b.hourly_rate,
         b.total_amount,
         b.booking_status,
         b.created_at,
         t.id as turf_id,
         t.name as turf_name,
         t.city as turf_city,
         t.address as turf_address,
         t.slot_duration_minutes,
         (
           SELECT image_url 
           FROM turf_images 
           WHERE turf_id = t.id 
           ORDER BY is_cover DESC, display_order ASC, id ASC 
           LIMIT 1
         ) as turf_cover_image,
         u.full_name as customer_name,
         u.email as customer_email,
         u.phone as customer_phone
       FROM bookings b
       JOIN turfs t ON b.turf_id = t.id
       JOIN users u ON b.user_id = u.id
       WHERE t.owner_id = ?
       ORDER BY b.booking_date DESC, b.start_time DESC`,
      [ownerId]
    )

    const formattedBookings = bookings.map((b) => ({
      ...b,
      start_time_formatted: formatTime12Hour(b.start_time),
      end_time_formatted: formatTime12Hour(b.end_time),
      total_amount: Number(b.total_amount),
      hourly_rate: Number(b.hourly_rate),
    }))

    return res.status(200).json({
      status: 'success',
      count: formattedBookings.length,
      bookings: formattedBookings,
    })
  } catch (error) {
    console.error('[getOwnerBookings error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve owner bookings.',
    })
  }
}
