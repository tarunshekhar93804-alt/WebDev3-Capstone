const mongoose = require('mongoose');

const showSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Show title is required'],
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true
    },
    category: {
      type: String,
      enum: ['Movie', 'Concert', 'Comedy', 'Theatre', 'Sports'],
      default: 'Movie'
    },
    city: {
      type: String,
      required: [true, 'City is required'],
      trim: true
    },
    venue: {
      type: String,
      required: [true, 'Venue is required'],
      trim: true
    },
    showTime: {
      type: Date,
      required: [true, 'Show date and time is required']
    },
    price: {
      type: Number,
      required: [true, 'Ticket price (INR) is required'],
      min: [0, 'Price cannot be negative']
    },
    totalSeats: {
      type: Number,
      required: true,
      default: 40,
      min: [1, 'Total seats must be at least 1'],
      max: [200, 'Total seats cannot exceed 200']
    },
    availableSeats: {
      type: Number,
      min: [0, 'Available seats cannot be negative']
    },
    bookedSeats: {
      type: [String],
      default: []
    },
    posterUrl: {
      type: String,
      default: ''
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  },
  { timestamps: true }
);

// Initialize availableSeats from totalSeats on creation
showSchema.pre('save', function (next) {
  if (this.isNew && this.availableSeats === undefined) {
    this.availableSeats = this.totalSeats;
  }
  next();
});

module.exports = mongoose.model('Show', showSchema);
