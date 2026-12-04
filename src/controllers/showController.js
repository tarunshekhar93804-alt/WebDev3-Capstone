const Show = require('../models/Show');
const bookingEvents = require('../events/bookingEvents');

// @desc    Get all shows (with optional category, city, search filters)
// @route   GET /api/shows
// @access  Public
const getShows = async (req, res, next) => {
  try {
    const { category, city, search } = req.query;
    const filter = {};

    if (category && category !== 'All') {
      filter.category = category;
    }
    if (city && city !== 'All') {
      filter.city = new RegExp(`^${city}$`, 'i');
    }
    if (search) {
      filter.$or = [
        { title: new RegExp(search, 'i') },
        { venue: new RegExp(search, 'i') },
        { description: new RegExp(search, 'i') }
      ];
    }

    const shows = await Show.find(filter).sort({ showTime: 1 });
    res.json({ success: true, count: shows.length, data: shows });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single show by ID
// @route   GET /api/shows/:id
// @access  Public
const getShowById = async (req, res, next) => {
  try {
    const show = await Show.findById(req.params.id);
    if (!show) {
      return res.status(404).json({ success: false, message: 'Show not found' });
    }
    res.json({ success: true, data: show });
  } catch (error) {
    next(error);
  }
};

// @desc    Create a new show/event
// @route   POST /api/shows
// @access  Private/Admin
const createShow = async (req, res, next) => {
  try {
    const { title, description, category, city, venue, showTime, price, totalSeats, posterUrl } = req.body;

    if (!title || !description || !city || !venue || !showTime || price === undefined) {
      return res.status(400).json({
        success: false,
        message: 'title, description, city, venue, showTime, and price are required'
      });
    }

    const seatsCount = Number(totalSeats) || 40;
    const show = await Show.create({
      title,
      description,
      category: category || 'Movie',
      city,
      venue,
      showTime,
      price: Number(price),
      totalSeats: seatsCount,
      availableSeats: seatsCount,
      posterUrl: posterUrl || '',
      createdBy: req.user._id
    });

    // Notify connected clients in real time
    bookingEvents.emit('show:created', {
      showId: show._id,
      title: show.title,
      city: show.city,
      category: show.category
    });

    res.status(201).json({ success: true, message: 'Show created successfully', data: show });
  } catch (error) {
    next(error);
  }
};

// @desc    Update show details
// @route   PUT /api/shows/:id
// @access  Private/Admin
const updateShow = async (req, res, next) => {
  try {
    const allowedFields = ['title', 'description', 'category', 'city', 'venue', 'showTime', 'price', 'posterUrl'];
    const updates = {};
    for (const key of allowedFields) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const show = await Show.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true
    });

    if (!show) {
      return res.status(404).json({ success: false, message: 'Show not found' });
    }

    res.json({ success: true, message: 'Show updated successfully', data: show });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a show
// @route   DELETE /api/shows/:id
// @access  Private/Admin
const deleteShow = async (req, res, next) => {
  try {
    const show = await Show.findByIdAndDelete(req.params.id);
    if (!show) {
      return res.status(404).json({ success: false, message: 'Show not found' });
    }
    res.json({ success: true, message: 'Show deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getShows,
  getShowById,
  createShow,
  updateShow,
  deleteShow
};
