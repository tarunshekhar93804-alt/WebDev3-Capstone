const EventEmitter = require('events');

/**
 * Central EventEmitter for decoupling domain actions (bookings, cancellations, new shows)
 * from real-time Socket.IO broadcasts and notifications.
 */
class BookingEventEmitter extends EventEmitter {}

const bookingEvents = new BookingEventEmitter();

module.exports = bookingEvents;
