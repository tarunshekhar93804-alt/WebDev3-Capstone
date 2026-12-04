require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const connectDB = require('./config/db');
const User = require('./models/User');
const Show = require('./models/Show');
const Booking = require('./models/Booking');

const seedData = async () => {
  try {
    await connectDB();

    // Clear existing collections for a clean demo state
    await Booking.deleteMany({});
    await Show.deleteMany({});
    await User.deleteMany({});

    // Create default Admin and Demo User
    const admin = await User.create({
      name: 'Admin Manager',
      email: 'admin@bookmyshow.in',
      password: 'password123',
      role: 'admin'
    });

    const user = await User.create({
      name: 'Demo User',
      email: 'user@bookmyshow.in',
      password: 'password123',
      role: 'user'
    });

    // Load sample shows from sample-data/shows.json
    const rawShows = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'sample-data', 'shows.json'), 'utf-8')
    );

    const showsToInsert = rawShows.map((item) => ({
      ...item,
      availableSeats: item.totalSeats,
      bookedSeats: [],
      createdBy: admin._id
    }));

    const createdShows = await Show.insertMany(showsToInsert);

    console.log(`[Seed] Created Admin: ${admin.email} / password123`);
    console.log(`[Seed] Created User:  ${user.email} / password123`);
    console.log(`[Seed] Inserted ${createdShows.length} sample shows.`);

    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error(`[Seed] Error: ${error.message}`);
    process.exit(1);
  }
};

seedData();
