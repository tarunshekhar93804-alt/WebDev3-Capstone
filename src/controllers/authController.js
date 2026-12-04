const jwt = require('jsonwebtoken');
const User = require('../models/User');

const generateToken = (user) => {
  return jwt.sign(
    { id: user._id, role: user.role },
    process.env.JWT_SECRET || 'dev_jwt_secret',
    { expiresIn: process.env.JWT_EXPIRE || '7d' }
  );
};

// @desc    Register a new user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required' });
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists' });
    }

    // Allow 'admin' only if explicitly passed during demo/testing, default to 'user'
    const assignedRole = role === 'admin' ? 'admin' : 'user';

    const user = await User.create({
      name,
      email,
      password,
      role: assignedRole
    });

    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'User registered successfully',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate user & get JWT
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required' });
    }

    const user = await User.findOne({ email: email.toLowerCase() }).select('+password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const token = generateToken(user);

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        avatar: user.avatar
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current logged-in user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  res.json({
    success: true,
    user: req.user
  });
};

// @desc    Redirect user to GitHub OAuth consent screen
// @route   GET /api/auth/github
// @access  Public
const githubAuthRedirect = (req, res) => {
  const clientId = process.env.GITHUB_CLIENT_ID;
  const callbackUrl = process.env.GITHUB_CALLBACK_URL || 'http://localhost:5000/api/auth/github/callback';

  if (!clientId || clientId === 'your_github_client_id') {
    return res.status(503).json({
      success: false,
      message: 'GitHub OAuth is not configured yet. Set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET in .env.'
    });
  }

  const githubUrl =
    `https://github.com/login/oauth/authorize` +
    `?client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(callbackUrl)}` +
    `&scope=user:email`;

  res.redirect(githubUrl);
};

// @desc    Handle GitHub OAuth callback, upsert user, issue JWT
// @route   GET /api/auth/github/callback
// @access  Public
const githubAuthCallback = async (req, res, next) => {
  try {
    const { code } = req.query;
    if (!code) {
      return res.status(400).json({ success: false, message: 'Missing GitHub authorization code' });
    }

    // 1. Exchange authorization code for access token
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.access_token) {
      return res.status(401).json({
        success: false,
        message: 'Failed to obtain GitHub access token',
        details: tokenData.error_description || tokenData.error
      });
    }

    // 2. Fetch GitHub user profile
    const profileRes = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'User-Agent': 'BookMyShow-Capstone'
      }
    });
    const profile = await profileRes.json();

    // 3. Fetch primary verified email if not public on profile
    let email = profile.email;
    if (!email) {
      const emailsRes = await fetch('https://api.github.com/user/emails', {
        headers: {
          Authorization: `Bearer ${tokenData.access_token}`,
          'User-Agent': 'BookMyShow-Capstone'
        }
      });
      const emails = await emailsRes.json();
      if (Array.isArray(emails)) {
        const primary = emails.find((e) => e.primary && e.verified) || emails[0];
        email = primary ? primary.email : `${profile.login}@users.noreply.github.com`;
      } else {
        email = `${profile.login}@users.noreply.github.com`;
      }
    }

    // 4. Find or create user in MongoDB
    let user = await User.findOne({ $or: [{ githubId: String(profile.id) }, { email: email.toLowerCase() }] });

    if (!user) {
      user = await User.create({
        name: profile.name || profile.login || 'GitHub User',
        email: email.toLowerCase(),
        githubId: String(profile.id),
        avatar: profile.avatar_url || '',
        role: 'user'
      });
    } else if (!user.githubId) {
      user.githubId = String(profile.id);
      user.avatar = user.avatar || profile.avatar_url || '';
      await user.save();
    }

    const token = generateToken(user);
    const clientUrl = process.env.CLIENT_URL || 'http://localhost:5000';

    // Redirect back to frontend with JWT token in query string
    res.redirect(`${clientUrl}/?token=${encodeURIComponent(token)}`);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  getMe,
  githubAuthRedirect,
  githubAuthCallback
};
