const Booking = require('../models/Booking');
const Show = require('../models/Show');
const { sendBookingConfirmationEmail } = require('../services/emailService');
const bookingEvents = require('../events/bookingEvents');

// @desc    Book tickets for a show
// @route   POST /api/bookings
// @access  Private (User / Admin)
const createBooking = async (req, res, next) => {
  try {
    const { showId, seats } = req.body;

    if (!showId || !Array.isArray(seats) || seats.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'showId and a non-empty seats array (e.g. ["A1", "A2"]) are required'
      });
    }

    // Deduplicate and normalize seat labels
    const requestedSeats = [...new Set(seats.map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
    if (requestedSeats.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid seat selection' });
    }

    // Atomic seat reservation: ensures seats are not already booked and enough seats remain
    const updatedShow = await Show.findOneAndUpdate(
      {
        _id: showId,
        availableSeats: { $gte: requestedSeats.length },
        bookedSeats: { $nin: requestedSeats }
      },
      {
        $push: { bookedSeats: { $each: requestedSeats } },
        $inc: { availableSeats: -requestedSeats.length }
      },
      { new: true }
    );

    if (!updatedShow) {
      const exists = await Show.findById(showId);
      if (!exists) {
        return res.status(404).json({ success: false, message: 'Show not found' });
      }
      return res.status(409).json({
        success: false,
        message: 'One or more selected seats are already booked or insufficient seats available'
      });
    }

    const totalAmount = updatedShow.price * requestedSeats.length;

    const booking = await Booking.create({
      user: req.user._id,
      show: updatedShow._id,
      seats: requestedSeats,
      seatCount: requestedSeats.length,
      totalAmount,
      status: 'confirmed'
    });

    // Send booking confirmation email
    const emailResult = await sendBookingConfirmationEmail({
      to: req.user.email,
      userName: req.user.name,
      booking,
      show: updatedShow
    });

    booking.emailSent = emailResult.sent;
    booking.emailPreviewUrl = emailResult.previewUrl;
    await booking.save();

    // Emit real-time event for Socket.IO listeners
    bookingEvents.emit('booking:created', {
      bookingCode: booking.bookingCode,
      showId: updatedShow._id,
      showTitle: updatedShow.title,
      userName: req.user.name,
      seats: requestedSeats,
      availableSeats: updatedShow.availableSeats,
      bookedSeats: updatedShow.bookedSeats
    });

    const populated = await Booking.findById(booking._id)
      .populate('show', 'title category city venue showTime price')
      .populate('user', 'name email role');

    res.status(201).json({
      success: true,
      message: 'Tickets booked successfully',
      data: populated
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get bookings for the currently logged-in user
// @route   GET /api/bookings/my
// @access  Private
const getMyBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find({ user: req.user._id })
      .populate('show', 'title category city venue showTime price')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: bookings.length, data: bookings });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all bookings across all users
// @route   GET /api/bookings
// @access  Private/Admin
const getAllBookings = async (req, res, next) => {
  try {
    const bookings = await Booking.find()
      .populate('show', 'title category city venue showTime price')
      .populate('user', 'name email role')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: bookings.length, data: bookings });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel a booking and release seats
// @route   PATCH /api/bookings/:id/cancel
// @access  Private (Owner or Admin)
const cancelBooking = async (req, res, next) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('show');
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }

    const isOwner = String(booking.user) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this booking' });
    }

    if (booking.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'Booking is already cancelled' });
    }

    booking.status = 'cancelled';
    await booking.save();

    // Release seats back to the show
    let updatedShow = null;
    if (booking.show) {
      updatedShow = await Show.findByIdAndUpdate(
        booking.show._id,
        {
          $pull: { bookedSeats: { $in: booking.seats } },
          $inc: { availableSeats: booking.seats.length }
        },
        { new: true }
      );
    }

    if (updatedShow) {
      bookingEvents.emit('booking:cancelled', {
        bookingCode: booking.bookingCode,
        showId: updatedShow._id,
        showTitle: updatedShow.title,
        userName: req.user.name,
        releasedSeats: booking.seats,
        availableSeats: updatedShow.availableSeats,
        bookedSeats: updatedShow.bookedSeats
      });
    }

    res.json({
      success: true,
      message: 'Booking cancelled and seats released',
      data: booking
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createBooking,
  getMyBookings,
  getAllBookings,
  cancelBooking
};
