const express = require('express');
const router = express.Router();
const {
  register,
  login,
  getMe,
  githubAuthRedirect,
  githubAuthCallback
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');

router.post('/register', register);
router.post('/login', login);
router.get('/me', protect, getMe);

// GitHub OAuth 2.0 routes
router.get('/github', githubAuthRedirect);
router.get('/github/callback', githubAuthCallback);

module.exports = router;
