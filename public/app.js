const state = {
  token: localStorage.getItem('bms_token') || '',
  user: null,
  shows: [],
  activeShow: null,
  selectedSeats: [],
  authMode: 'login'
};

const socket = io();

// Capture JWT returned from GitHub OAuth redirect (?token=...)
(function handleOAuthToken() {
  const params = new URLSearchParams(window.location.search);
  const oauthToken = params.get('token');
  if (oauthToken) {
    state.token = oauthToken;
    localStorage.setItem('bms_token', oauthToken);
    window.history.replaceState({}, document.title, '/');
  }
})();

async function apiFetch(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) {
    headers.Authorization = `Bearer ${state.token}`;
  }
  const res = await fetch(url, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || 'Request failed');
  }
  return data;
}

function showBanner(text) {
  const banner = document.getElementById('liveBanner');
  banner.textContent = text;
  banner.classList.remove('hidden');
  setTimeout(() => banner.classList.add('hidden'), 5000);
}

function addActivity(text) {
  const feed = document.getElementById('activityFeed');
  const li = document.createElement('li');
  li.textContent = `[${new Date().toLocaleTimeString('en-IN')}] ${text}`;
  feed.prepend(li);
}

// --- Socket.IO Listeners ---
socket.on('connect', () => {
  socket.emit('joinRoom', { room: 'lobby', userName: state.user?.name || 'Guest' });
});

socket.on('onlineCount', (count) => {
  document.getElementById('onlineBadge').textContent = `Online: ${count}`;
});

socket.on('liveNotification', (payload) => {
  showBanner(payload.message);
  addActivity(payload.message);
});

socket.on('seatUpdate', (payload) => {
  const show = state.shows.find((s) => s._id === payload.showId);
  if (show) {
    show.availableSeats = payload.availableSeats;
    show.bookedSeats = payload.bookedSeats;
    renderShows();
    if (state.activeShow && state.activeShow._id === payload.showId) {
      state.activeShow = show;
      state.selectedSeats = state.selectedSeats.filter((s) => !show.bookedSeats.includes(s));
      renderSeatGrid();
    }
  }
});

socket.on('chatMessage', (msg) => {
  const box = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<strong>${msg.sender}:</strong> ${msg.text}`;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
});

// --- Auth & User ---
async function loadCurrentUser() {
  if (!state.token) {
    state.user = null;
    renderAuthControls();
    return;
  }
  try {
    const res = await apiFetch('/api/auth/me');
    state.user = res.user;
  } catch {
    state.token = '';
    state.user = null;
    localStorage.removeItem('bms_token');
  }
  renderAuthControls();
}

function renderAuthControls() {
  const controls = document.getElementById('userControls');
  const adminTabBtn = document.getElementById('adminTabBtn');

  if (state.user) {
    controls.innerHTML = `
      <span style="margin-right:10px; font-size:0.9rem;">Hi, <strong>${state.user.name}</strong> (${state.user.role})</span>
      <button class="btn btn-outline" id="logoutBtn">Logout</button>
    `;
    document.getElementById('logoutBtn').addEventListener('click', () => {
      state.token = '';
      state.user = null;
      localStorage.removeItem('bms_token');
      renderAuthControls();
      loadMyBookings();
    });

    if (state.user.role === 'admin') {
      adminTabBtn.classList.remove('hidden');
      loadAdminBookings();
    } else {
      adminTabBtn.classList.add('hidden');
    }
  } else {
    controls.innerHTML = `<button class="btn btn-outline" id="openAuthBtn">Login / Sign Up</button>`;
    document.getElementById('openAuthBtn').addEventListener('click', () => {
      document.getElementById('authModal').classList.remove('hidden');
    });
    adminTabBtn.classList.add('hidden');
  }
}

// --- Shows ---
async function loadShows() {
  const search = document.getElementById('searchInput').value.trim();
  const category = document.getElementById('categoryFilter').value;
  const city = document.getElementById('cityFilter').value;

  const params = new URLSearchParams();
  if (search) params.set('search', search);
  if (category !== 'All') params.set('category', category);
  if (city !== 'All') params.set('city', city);

  try {
    const res = await apiFetch(`/api/shows?${params.toString()}`);
    state.shows = res.data;
    renderShows();
  } catch (err) {
    showBanner(`Error loading shows: ${err.message}`);
  }
}

function renderShows() {
  const grid = document.getElementById('showsGrid');
  if (!state.shows.length) {
    grid.innerHTML = `<p class="muted">No shows found. Run <code>npm run seed</code> or add a show as Admin.</p>`;
    return;
  }

  grid.innerHTML = state.shows
    .map((show) => {
      const dateText = new Date(show.showTime).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short'
      });
      const bgStyle = show.posterUrl ? `background-image:url('${show.posterUrl}')` : '';
      const adminDel =
        state.user?.role === 'admin'
          ? `<button class="btn btn-danger btn-sm" onclick="deleteShow('${show._id}')">Delete</button>`
          : '';

      return `
        <div class="show-card">
          <div class="show-poster" style="${bgStyle}"></div>
          <div class="show-body">
            <span class="show-meta">${show.category} • ${show.city}</span>
            <h3>${show.title}</h3>
            <p class="show-meta">${show.venue}<br/>${dateText}</p>
            <p class="show-meta">Available Seats: <strong>${show.availableSeats} / ${show.totalSeats}</strong></p>
            <div class="show-footer">
              <span class="price">₹${show.price}</span>
              <div style="display:flex; gap:6px;">
                ${adminDel}
                <button class="btn btn-primary btn-sm" onclick="openSeatModal('${show._id}')">Book</button>
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

window.openSeatModal = function (showId) {
  if (!state.user) {
    document.getElementById('authModal').classList.remove('hidden');
    return;
  }
  const show = state.shows.find((s) => s._id === showId);
  if (!show) return;

  state.activeShow = show;
  state.selectedSeats = [];
  document.getElementById('seatModalTitle').textContent = show.title;
  document.getElementById('seatModalMeta').textContent = `${show.venue}, ${show.city} • ₹${show.price} per seat`;
  renderSeatGrid();
  document.getElementById('seatModal').classList.remove('hidden');
};

function renderSeatGrid() {
  const show = state.activeShow;
  const grid = document.getElementById('seatGrid');
  const rows = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  const total = show.totalSeats || 40;
  const labels = [];

  for (let i = 0; i < total; i++) {
    const r = rows[Math.floor(i / 8)] || 'Z';
    const c = (i % 8) + 1;
    labels.push(`${r}${c}`);
  }

  grid.innerHTML = labels
    .map((label) => {
      const isBooked = (show.bookedSeats || []).includes(label);
      const isSelected = state.selectedSeats.includes(label);
      const cls = isBooked ? 'seat booked' : isSelected ? 'seat selected' : 'seat';
      return `<button type="button" class="${cls}" ${isBooked ? 'disabled' : ''} onclick="toggleSeat('${label}')">${label}</button>`;
    })
    .join('');

  document.getElementById('selectedSeatsText').textContent = state.selectedSeats.length
    ? state.selectedSeats.join(', ')
    : 'None';
  document.getElementById('selectedTotalText').textContent = state.selectedSeats.length * show.price;
}

window.toggleSeat = function (label) {
  if (state.selectedSeats.includes(label)) {
    state.selectedSeats = state.selectedSeats.filter((s) => s !== label);
  } else {
    state.selectedSeats.push(label);
  }
  renderSeatGrid();
};

document.getElementById('confirmBookingBtn').addEventListener('click', async () => {
  if (!state.activeShow || !state.selectedSeats.length) {
    alert('Please select at least one seat.');
    return;
  }
  try {
    const res = await apiFetch('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        showId: state.activeShow._id,
        seats: state.selectedSeats
      })
    });
    document.getElementById('seatModal').classList.add('hidden');
    const previewMsg = res.data.emailPreviewUrl
      ? ` Confirmation email preview: ${res.data.emailPreviewUrl}`
      : '';
    alert(`Booking Confirmed! Code: ${res.data.bookingCode}.${previewMsg}`);
    loadShows();
    loadMyBookings();
    if (state.user?.role === 'admin') loadAdminBookings();
  } catch (err) {
    alert(err.message);
  }
});

// --- Bookings ---
async function loadMyBookings() {
  const container = document.getElementById('bookingsList');
  if (!state.user) {
    container.innerHTML = `<p class="muted">Please log in to view your bookings.</p>`;
    return;
  }
  try {
    const res = await apiFetch('/api/bookings/my');
    if (!res.data.length) {
      container.innerHTML = `<p class="muted">No bookings yet.</p>`;
      return;
    }
    container.innerHTML = res.data
      .map(
        (b) => `
      <div class="booking-item">
        <div>
          <strong>${b.show?.title || 'Deleted Show'}</strong> — <code>${b.bookingCode}</code><br/>
          <span class="show-meta">Seats: ${b.seats.join(', ')} • Total: ₹${b.totalAmount} • Status: <strong>${b.status.toUpperCase()}</strong></span>
          ${b.emailPreviewUrl ? `<br/><a href="${b.emailPreviewUrl}" target="_blank" style="color:#60a5fa; font-size:0.82rem;">View Confirmation Email</a>` : ''}
        </div>
        ${
          b.status === 'confirmed'
            ? `<button class="btn btn-danger btn-sm" onclick="cancelBooking('${b._id}')">Cancel</button>`
            : ''
        }
      </div>
    `
      )
      .join('');
  } catch (err) {
    container.innerHTML = `<p class="muted">${err.message}</p>`;
  }
}

window.cancelBooking = async function (bookingId) {
  try {
    await apiFetch(`/api/bookings/${bookingId}/cancel`, { method: 'PATCH' });
    loadShows();
    loadMyBookings();
    if (state.user?.role === 'admin') loadAdminBookings();
  } catch (err) {
    alert(err.message);
  }
};

// --- Admin ---
async function loadAdminBookings() {
  const container = document.getElementById('adminBookingsList');
  if (state.user?.role !== 'admin') return;
  try {
    const res = await apiFetch('/api/bookings');
    if (!res.data.length) {
      container.innerHTML = `<p class="muted">No platform bookings yet.</p>`;
      return;
    }
    container.innerHTML = res.data
      .map(
        (b) => `
      <div class="booking-item">
        <div>
          <strong>${b.bookingCode}</strong> — ${b.show?.title || 'N/A'}<br/>
          <span class="show-meta">${b.user?.name} (${b.user?.email}) • Seats: ${b.seats.join(', ')} • ₹${b.totalAmount} • ${b.status}</span>
        </div>
      </div>
    `
      )
      .join('');
  } catch (err) {
    container.innerHTML = `<p class="muted">${err.message}</p>`;
  }
}

window.deleteShow = async function (showId) {
  try {
    await apiFetch(`/api/shows/${showId}`, { method: 'DELETE' });
    loadShows();
  } catch (err) {
    alert(err.message);
  }
};

document.getElementById('createShowForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    await apiFetch('/api/shows', { method: 'POST', body: JSON.stringify(payload) });
    form.reset();
    loadShows();
    alert('Show created successfully!');
  } catch (err) {
    alert(err.message);
  }
});

// --- Chat Form ---
document.getElementById('chatForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;
  socket.emit('chatMessage', {
    room: 'lobby',
    sender: state.user?.name || 'Guest',
    text
  });
  input.value = '';
});

// --- Tabs & Modals ---
document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'bookingsTab') loadMyBookings();
    if (btn.dataset.tab === 'adminTab') loadAdminBookings();
  });
});

document.getElementById('applyFilterBtn').addEventListener('click', loadShows);
document.getElementById('closeAuthBtn').addEventListener('click', () => {
  document.getElementById('authModal').classList.add('hidden');
});
document.getElementById('closeSeatBtn').addEventListener('click', () => {
  document.getElementById('seatModal').classList.add('hidden');
});

function setAuthMode(mode) {
  state.authMode = mode;
  const isReg = mode === 'register';
  document.getElementById('authTitle').textContent = isReg ? 'Create Account' : 'Login to BookMyShow';
  document.getElementById('authSubmitBtn').textContent = isReg ? 'Sign Up' : 'Login';
  document.getElementById('authName').classList.toggle('hidden', !isReg);
  document.getElementById('authRole').classList.toggle('hidden', !isReg);
  document.getElementById('modeLoginBtn').classList.toggle('active', !isReg);
  document.getElementById('modeRegisterBtn').classList.toggle('active', isReg);
}

document.getElementById('modeLoginBtn').addEventListener('click', () => setAuthMode('login'));
document.getElementById('modeRegisterBtn').addEventListener('click', () => setAuthMode('register'));

document.getElementById('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('authEmail').value.trim();
  const password = document.getElementById('authPassword').value;
  const name = document.getElementById('authName').value.trim();
  const role = document.getElementById('authRole').value;

  const endpoint = state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
  const body = state.authMode === 'register' ? { name, email, password, role } : { email, password };

  try {
    const res = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
    state.token = res.token;
    state.user = res.user;
    localStorage.setItem('bms_token', res.token);
    document.getElementById('authModal').classList.add('hidden');
    renderAuthControls();
    loadMyBookings();
    renderShows();
  } catch (err) {
    alert(err.message);
  }
});

// Initialize
(async function init() {
  await loadCurrentUser();
  await loadShows();
})();
