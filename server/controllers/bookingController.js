import crypto from 'crypto'
import pool from '../config/db.js'

const TIME_STR_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$|^24:00(?::00)?$/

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
  const ampm = hours >= 12 && hours < 24 ? 'PM' : 'AM'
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
 * Helper: Generates unique, readable booking code e.g. BMS-20261119-A3F9C2
 */
function generateBookingCode(dateStr) {
  const cleanDate = (dateStr || getTodayString()).replace(/-/g, '')
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase()
  return `BMS-${cleanDate}-${randomSuffix}`
}

/**
 * Releases expired pending booking holds back to 'cancelled' and frees held turf_slots.
 * Safe to run inside an existing transaction connection or against the pool.
 */
export async function releaseExpiredBookingHolds(dbConn = pool, turfId = null) {
  const turfFilterBooking = turfId ? 'AND turf_id = ?' : ''
  const turfFilterSlot = turfId ? 'AND turf_id = ?' : ''
  const params = turfId ? [turfId] : []

  // 1. Mark expired pending bookings (including legacy NULL-hold pending bookings only if explicitly timed out?
  // Note: active checkout holds always set hold_expires_at = NOW() + 10 min; anything with hold_expires_at <= NOW() is expired.)
  await dbConn.query(
    `UPDATE bookings
     SET booking_status = 'cancelled',
         cancellation_reason = COALESCE(cancellation_reason, 'Booking hold expired before payment completion.'),
         cancelled_at = COALESCE(cancelled_at, NOW()),
         hold_expires_at = NULL,
         updated_at = NOW()
     WHERE booking_status = 'pending'
       AND hold_expires_at IS NOT NULL
       AND hold_expires_at <= NOW()
       ${turfFilterBooking}`,
    params
  )

  // 2. Release expired hold slots or slots still linked to cancelled bookings
  await dbConn.query(
    `UPDATE turf_slots ts
     LEFT JOIN bookings b ON ts.booking_id = b.id
     SET ts.status = 'available',
         ts.hold_expires_at = NULL,
         ts.locked_by_user_id = NULL,
         ts.booking_id = NULL,
         ts.updated_at = NOW()
     WHERE ts.status = 'hold'
       ${turfFilterSlot ? 'AND ts.turf_id = ?' : ''}
       AND (
         (ts.hold_expires_at IS NOT NULL AND ts.hold_expires_at <= NOW())
         OR (ts.hold_expires_at IS NULL AND (b.id IS NULL OR b.booking_status = 'cancelled'))
         OR b.booking_status = 'cancelled'
       )`,
    params
  )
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

    // Release any expired holds for this turf before reading slot availability
    await releaseExpiredBookingHolds(pool, turfId)

    // 2. Fetch existing slot records in turf_slots for this date
    const [existingSlots] = await pool.query(
      `SELECT id, start_time, end_time, price, status, hold_expires_at, locked_by_user_id
       FROM turf_slots
       WHERE turf_id = ? AND slot_date = ?`,
      [turfId, date]
    )

    // Also fetch active bookings on this date to distinguish confirmed vs active payment hold
    const [activeBookings] = await pool.query(
      `SELECT start_time, end_time, booking_status
       FROM bookings
       WHERE turf_id = ? AND booking_date = ?
         AND (
           booking_status = 'confirmed'
           OR (booking_status = 'pending' AND hold_expires_at > NOW())
         )`,
      [turfId, date]
    )

    const confirmedRanges = activeBookings
      .filter((b) => b.booking_status === 'confirmed')
      .map((b) => ({
        startMins: timeToMinutes(b.start_time),
        endMins: timeToMinutes(b.end_time),
      }))

    const holdRanges = activeBookings
      .filter((b) => b.booking_status === 'pending')
      .map((b) => ({
        startMins: timeToMinutes(b.start_time),
        endMins: timeToMinutes(b.end_time),
      }))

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
      const slotEndMins = curr + duration
      const startTimeSql = minutesToTime(curr)
      const endTimeSql = minutesToTime(slotEndMins)
      const timeKey = startTimeSql.slice(0, 5)

      let isAvailable = true
      let status = 'available'
      const existingRecord = slotMap.get(timeKey)

      const overlapsConfirmed = confirmedRanges.some(
        (range) => range.startMins < slotEndMins && range.endMins > curr
      )
      const overlapsHold = holdRanges.some(
        (range) => range.startMins < slotEndMins && range.endMins > curr
      )

      if (isPastDate) {
        isAvailable = false
        status = 'past'
      } else if (isToday && curr <= currentMins) {
        // Slot has already started or passed today
        isAvailable = false
        status = 'past'
      } else if (overlapsConfirmed) {
        isAvailable = false
        status = 'booked'
      } else if (overlapsHold) {
        isAvailable = false
        status = 'hold'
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
 * Protected (Verified Customer only): Creates a continuous single or multi-slot turf reservation
 * inside a MySQL transaction with deterministic row locking and double-booking prevention.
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

    // 2. Email verification enforcement for customers
    if (!user.email_verified) {
      return res.status(403).json({
        status: 'error',
        code: 'EMAIL_NOT_VERIFIED',
        message: 'Please verify your email address before booking a turf.',
      })
    }

    let { turf_id, date, start_time, end_time, slot_times, slots } = req.body

    turf_id = Number(turf_id)
    date = typeof date === 'string' ? date.trim() : ''
    start_time = typeof start_time === 'string' ? start_time.trim() : ''
    end_time = typeof end_time === 'string' ? end_time.trim() : ''
    const requestedSlotList = Array.isArray(slot_times)
      ? slot_times
      : Array.isArray(slots)
      ? slots
      : null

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

    // Check calendar validity of date (e.g. reject 2026-02-31)
    const [yr, mo, dy] = date.split('-').map(Number)
    const parsedDate = new Date(yr, mo - 1, dy)
    if (
      parsedDate.getFullYear() !== yr ||
      parsedDate.getMonth() !== mo - 1 ||
      parsedDate.getDate() !== dy
    ) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid calendar booking date.',
      })
    }

    // 3. Validate turf existence and status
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

    const openMins = timeToMinutes(turf.opening_time || '06:00:00')
    const closeMins = timeToMinutes(turf.closing_time || '23:00:00')
    const slotDuration = Number(turf.slot_duration_minutes) || 60

    // 4. Resolve & validate start/end time range (including continuity check if slot list given)
    let startMins = null
    let endMins = null

    if (requestedSlotList !== null) {
      if (requestedSlotList.length === 0) {
        return res.status(400).json({
          status: 'error',
          message: 'Please select at least one time slot.',
        })
      }

      const normalizedList = []
      for (const s of requestedSlotList) {
        const str = typeof s === 'string' ? s.trim() : ''
        if (!TIME_STR_REGEX.test(str)) {
          return res.status(400).json({
            status: 'error',
            message: 'Invalid time slot format provided.',
          })
        }
        normalizedList.push(timeToMinutes(str))
      }

      // Sort ascending and verify uniqueness + consecutive continuity
      normalizedList.sort((a, b) => a - b)
      for (let i = 1; i < normalizedList.length; i++) {
        if (normalizedList[i] === normalizedList[i - 1]) {
          return res.status(400).json({
            status: 'error',
            message: 'Duplicate slots detected in selection.',
          })
        }
        if (normalizedList[i] - normalizedList[i - 1] !== slotDuration) {
          return res.status(400).json({
            status: 'error',
            message: 'Selected slots must be consecutive with no gaps.',
          })
        }
      }

      startMins = normalizedList[0]
      endMins = normalizedList[normalizedList.length - 1] + slotDuration

      if (start_time && TIME_STR_REGEX.test(start_time) && timeToMinutes(start_time) !== startMins) {
        return res.status(400).json({
          status: 'error',
          message: 'Start time does not match the selected slots.',
        })
      }
      if (end_time && TIME_STR_REGEX.test(end_time) && timeToMinutes(end_time) !== endMins) {
        return res.status(400).json({
          status: 'error',
          message: 'End time does not match the selected slots.',
        })
      }
    } else {
      if (!start_time || !TIME_STR_REGEX.test(start_time)) {
        return res.status(400).json({
          status: 'error',
          message: 'A valid start time is required.',
        })
      }

      startMins = timeToMinutes(start_time)
      if (end_time) {
        if (!TIME_STR_REGEX.test(end_time)) {
          return res.status(400).json({
            status: 'error',
            message: 'A valid end time is required.',
          })
        }
        endMins = timeToMinutes(end_time)
      } else {
        // Default to 1 slot when end_time is omitted
        endMins = startMins + slotDuration
      }
    }

    if (endMins <= startMins) {
      return res.status(400).json({
        status: 'error',
        message: 'End time must be after start time.',
      })
    }

    if (startMins < openMins || endMins > closeMins) {
      return res.status(400).json({
        status: 'error',
        message: `Selected time range falls outside the turf operating hours (${turf.opening_time.slice(0, 5)} - ${turf.closing_time.slice(0, 5)}).`,
      })
    }

    if ((startMins - openMins) % slotDuration !== 0 || (endMins - startMins) % slotDuration !== 0) {
      return res.status(400).json({
        status: 'error',
        message: `Selected time range must align with ${slotDuration}-minute slot intervals.`,
      })
    }

    // 5. Validate timing against past date / past time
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
        message: 'Cannot book a time slot or range that has already started or passed.',
      })
    }

    const startTimeSql = minutesToTime(startMins)
    const endTimeSql = minutesToTime(endMins)
    const totalDurationMinutes = endMins - startMins
    const hourlyRate = Number(turf.price_per_hour)
    const pricePerSlot = Number(((hourlyRate * slotDuration) / 60).toFixed(2))
    const totalAmount = Number(((hourlyRate * totalDurationMinutes) / 60).toFixed(2))

    // Build all constituent slot intervals in the continuous range
    const slotIntervals = []
    for (let m = startMins; m < endMins; m += slotDuration) {
      slotIntervals.push({
        startSql: minutesToTime(m),
        endSql: minutesToTime(m + slotDuration),
      })
    }
    const slotStartTimes = slotIntervals.map((s) => s.startSql)

    // 6. BEGIN TRANSACTION with Deterministic Pessimistic Row Locking
    await connection.beginTransaction()

    // Release expired holds inside transaction before acquiring slot locks
    await releaseExpiredBookingHolds(connection, turf_id)

    // Step A: Ensure all slot records exist in turf_slots (idempotent upserts in ascending order)
    for (const s of slotIntervals) {
      await connection.query(
        `INSERT INTO turf_slots (turf_id, slot_date, start_time, end_time, price, status)
         VALUES (?, ?, ?, ?, ?, 'available')
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id)`,
        [turf_id, date, s.startSql, s.endSql, pricePerSlot]
      )
    }

    // Step B: Acquire row locks on ALL selected slots in ascending order (deadlock-safe)
    const [slotRows] = await connection.query(
      `SELECT id, start_time, status, hold_expires_at, locked_by_user_id
       FROM turf_slots
       WHERE turf_id = ? AND slot_date = ? AND start_time IN (?)
       ORDER BY start_time ASC
       FOR UPDATE`,
      [turf_id, date, slotStartTimes]
    )

    if (slotRows.length !== slotIntervals.length) {
      await connection.rollback()
      return res.status(500).json({
        status: 'error',
        message: 'Failed to lock all selected slots for reservation.',
      })
    }

    // Step C: Verify EVERY single slot in the range is available (none booked/maintenance/active hold)
    const now = new Date()
    const blockedSlot = slotRows.find((slot) => {
      const isHoldActive =
        slot.status === 'hold' &&
        slot.hold_expires_at &&
        new Date(slot.hold_expires_at) > now
      return slot.status === 'booked' || slot.status === 'maintenance' || isHoldActive
    })

    if (blockedSlot) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message:
          'One or more slots in the selected range are already booked or reserved. Please select a different time range.',
      })
    }

    // Step D: Lock & recheck overlapping active bookings in bookings table
    const [existingBookings] = await connection.query(
      `SELECT id FROM bookings
       WHERE turf_id = ? AND booking_date = ?
         AND (
           booking_status = 'confirmed'
           OR (booking_status = 'pending' AND hold_expires_at > NOW())
         )
         AND start_time < ? AND end_time > ?
       FOR UPDATE`,
      [turf_id, date, endTimeSql, startTimeSql]
    )

    if (existingBookings.length > 0) {
      await connection.rollback()
      return res.status(409).json({
        status: 'error',
        message:
          'Selected time range overlaps with an existing reservation. Double-booking prevented.',
      })
    }

        // Step E: Generate booking code & create a pending booking
    // The reservation expires after 10 minutes if payment is not completed.
    const bookingCode = generateBookingCode(date)

    const [bookingResult] = await connection.query(
      `INSERT INTO bookings (
         booking_code, user_id, turf_id, slot_id, booking_date,
         start_time, end_time, duration_minutes, hourly_rate,
         total_amount, booking_status, hold_expires_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending',
         DATE_ADD(NOW(), INTERVAL 10 MINUTE))`,
      [
        bookingCode,
        user.id,
        turf_id,
        slotRows[0].id,
        date,
        startTimeSql,
        endTimeSql,
        totalDurationMinutes,
        hourlyRate,
        totalAmount,
      ]
    )

    const bookingId = bookingResult.insertId
    const slotIds = slotRows.map((s) => s.id)

    // Step F: Temporarily hold all selected slots for 10 minutes.
    await connection.query(
      `UPDATE turf_slots
       SET status = 'hold',
           locked_by_user_id = ?,
           booking_id = ?,
           hold_expires_at = DATE_ADD(NOW(), INTERVAL 10 MINUTE),
           updated_at = NOW()
       WHERE id IN (?)`,
      [user.id, bookingId, slotIds]
    )

    const [createdRow] = await connection.query(
      'SELECT hold_expires_at FROM bookings WHERE id = ?',
      [bookingId]
    )

    // Commit entire atomic reservation
    await connection.commit()

    return res.status(201).json({
      status: 'success',
      message: 'Booking reserved successfully!',
      booking: {
        id: bookingId,
        booking_code: bookingCode,
        turf_id,
        turf_name: turf.name,
        booking_date: date,
        start_time: startTimeSql,
        end_time: endTimeSql,
        start_time_formatted: formatTime12Hour(startTimeSql),
        end_time_formatted: formatTime12Hour(endTimeSql),
        duration_minutes: totalDurationMinutes,
        slots_count: slotRows.length,
        hourly_rate: hourlyRate,
        total_amount: totalAmount,
        booking_status: 'pending',
        hold_expires_at: createdRow[0]?.hold_expires_at || null,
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

    // Clean up expired holds so customer booking list reflects accurate statuses
    await releaseExpiredBookingHolds(pool)

    const [bookings] = await pool.query(
      `SELECT 
         b.id,
         b.booking_code,
         DATE_FORMAT(b.booking_date, '%Y-%m-%d') as booking_date,
         b.start_time,
         b.end_time,
         COALESCE(b.duration_minutes, TIMESTAMPDIFF(MINUTE, b.start_time, b.end_time)) as duration_minutes,
         b.hourly_rate,
         b.total_amount,
         b.booking_status,
         b.hold_expires_at,
         b.cancellation_reason,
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
      duration_minutes: Number(b.duration_minutes) || (timeToMinutes(b.end_time) - timeToMinutes(b.start_time)),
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
         COALESCE(b.duration_minutes, TIMESTAMPDIFF(MINUTE, b.start_time, b.end_time)) as duration_minutes,
         t.name as turf_name,
         t.city as turf_city,
         t.address as turf_address,
         t.sports_supported,
         o.user_id as turf_owner_user_id,
         u.full_name as customer_name,
         u.email as customer_email,
         u.phone as customer_phone
       FROM bookings b
       JOIN turfs t ON b.turf_id = t.id
       JOIN turf_owners o ON t.owner_id = o.id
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
    const isCustomer = req.user.id === booking.user_id
    const isTurfOwner = req.user.id === booking.turf_owner_user_id
    const isAdmin = req.user.role === 'admin'

    if (!isCustomer && !isTurfOwner && !isAdmin) {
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
        duration_minutes: Number(booking.duration_minutes) || (timeToMinutes(booking.end_time) - timeToMinutes(booking.start_time)),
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

export async function cancelPendingBooking(req, res) {
  const connection = await pool.getConnection()
  let inTransaction = false
  try {
    const userId = req.user.id
    const bookingId = Number(req.params.id)

    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid booking ID.',
      })
    }

    await connection.beginTransaction()
    inTransaction = true

    const [bookings] = await connection.query(
      `SELECT id, user_id, booking_status
       FROM bookings
       WHERE id = ? AND user_id = ?
       FOR UPDATE`,
      [bookingId, userId]
    )

    if (bookings.length === 0) {
      await connection.rollback()
      return res.status(404).json({
        status: 'error',
        message: 'Booking not found.',
      })
    }

    const booking = bookings[0]

    if (booking.booking_status === 'confirmed' || booking.booking_status === 'completed') {
      await connection.rollback()
      return res.status(400).json({
        status: 'error',
        message: 'Confirmed or completed bookings cannot be cancelled through hold release.',
      })
    }

    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 250)
        : 'Cancelled by customer before payment completion.'

    await connection.query(
      `UPDATE bookings
       SET booking_status = 'cancelled',
           cancellation_reason = COALESCE(cancellation_reason, ?),
           cancelled_at = COALESCE(cancelled_at, NOW()),
           hold_expires_at = NULL,
           updated_at = NOW()
       WHERE id = ?`,
      [reason, bookingId]
    )

    await connection.query(
      `UPDATE payments
       SET status = 'failed',
           failure_reason = COALESCE(failure_reason, ?),
           updated_at = NOW()
       WHERE booking_id = ? AND status = 'pending'`,
      [reason, bookingId]
    )

    await connection.query(
      `UPDATE turf_slots
       SET status = 'available',
           hold_expires_at = NULL,
           locked_by_user_id = NULL,
           booking_id = NULL,
           updated_at = NOW()
       WHERE booking_id = ? AND status = 'hold'`,
      [bookingId]
    )

    await connection.commit()
    return res.status(200).json({
      status: 'success',
      message: 'Pending booking cancelled and slots released.',
      booking_id: bookingId,
    })
  } catch (error) {
    if (inTransaction) {
      try {
        await connection.rollback()
      } catch {}
    }
    console.error('[cancelPendingBooking error]:', error)
    return res.status(500).json({
      status: 'error',
      message: 'Failed to cancel pending booking.',
    })
  } finally {
    connection.release()
  }
}

/**
 * GET /api/bookings/owner/my-turf-bookings
 * Protected (Turf Owner): Lists all bookings for turfs owned by the authenticated owner.
 */
export async function getOwnerBookings(req, res) {
  try {
    const userId = req.user.id

    // Clean up expired holds so owner dashboard shows accurate booking statuses
    await releaseExpiredBookingHolds(pool)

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
         COALESCE(b.duration_minutes, TIMESTAMPDIFF(MINUTE, b.start_time, b.end_time)) as duration_minutes,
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
      duration_minutes: Number(b.duration_minutes) || (timeToMinutes(b.end_time) - timeToMinutes(b.start_time)),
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
