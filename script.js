// script.js — Full JS for Quirk Hotel (INR currency)

// ====== Configuration ======
const ADULT_RATE = 500;   // ₹ per extra adult per night (first adult included in room price)
const CHILD_RATE = 250;   // ₹ per child per night
const TAX_RATE = 0.10;    // 10% tax

// EmailJS config: replace with your real values
const EMAILJS_SERVICE_ID = "service_eswz1xg";        // <-- replace if different
const EMAILJS_TEMPLATE_CONFIRM = "template_t26n9a8"; // <-- replace with your template id
const EMAILJS_TEMPLATE_CANCELLATION = "template_zpn3i5h"; // <-- set your cancellation template id
const EMAILJS_PUBLIC_KEY = "xWAqE8uS2tP2paZZM";     // <-- replace with your public key

// ====== Data ======
let rooms = [
    { id: 1, number: '101', type: 'Single',  price: 9900,  capacity: 2, status: 'available' },
    { id: 2, number: '102', type: 'Single',  price: 9900,  capacity: 2, status: 'available' },
    { id: 3, number: '103', type: 'Double',  price: 14900, capacity: 4, status: 'available' },
    { id: 4, number: '104', type: 'Double',  price: 14900, capacity: 4, status: 'available' },
    { id: 5, number: '201', type: 'Suite',   price: 29900, capacity: 6, status: 'available' },
    { id: 6, number: '202', type: 'Suite',   price: 29900, capacity: 6, status: 'available' },
    { id: 7, number: '203', type: 'Deluxe',  price: 19900, capacity: 4, status: 'available' },
    { id: 8, number: '204', type: 'Deluxe',  price: 19900, capacity: 4, status: 'available' }
];

let bookings = [];
let bookingIdCounter = 1;
let selectedPaymentMethod = '';
let pendingCancellationId = null;

// ====== EmailJS init (defensive) ======
(function initEmailJs() {
    if (typeof emailjs !== 'undefined') {
        try {
            // Accept either object or single arg init depending on EmailJS version
            if (emailjs.init.length === 1) {
                emailjs.init(EMAILJS_PUBLIC_KEY);
            } else {
                // older versions used object form; still safe to call
                emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
            }
            console.log("EmailJS initialized");
        } catch (err) {
            console.warn("EmailJS init error:", err);
        }
    } else {
        console.warn("EmailJS library not loaded. Confirmation emails will be skipped.");
    }
})();

// ====== Initialization ======
function init() {
    renderRooms();
    renderDashboard();
    setMinDate();
}
function setMinDate() {
    const today = new Date().toISOString().split('T')[0];
    const checkinEl = document.getElementById('checkinDate');
    const checkoutEl = document.getElementById('checkoutDate');
    if (checkinEl) checkinEl.min = today;
    if (checkoutEl) checkoutEl.min = today;

    if (checkinEl && checkoutEl) {
        checkinEl.addEventListener('change', function () {
            if (this.value) {
                const checkin = new Date(this.value);
                checkin.setDate(checkin.getDate() + 1);
                checkoutEl.min = checkin.toISOString().split('T')[0];
            }
        });
    }
}
document.addEventListener('DOMContentLoaded', init);

// ====== UI / Navigation ======
function showSection(sectionId) {
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

    const section = document.getElementById(sectionId);
    if (section) section.classList.add('active');

    const button = document.querySelector(`.nav-btn[onclick="showSection('${sectionId}')"]`);
    if (button) button.classList.add('active');

    if (sectionId === 'manage') renderBookings();
    if (sectionId === 'dashboard') renderDashboard();
}

// ====== Render Rooms ======
function renderRooms() {
    const grid = document.getElementById('roomsGrid');
    if (!grid) return;

    grid.innerHTML = rooms.map(room => `
        <div class="room-card ${room.status}">
            <div class="room-header">
                <div class="room-number">Room ${room.number}</div>
                <span class="status-badge">${room.status.toUpperCase()}</span>
            </div>
            <div class="room-type">${room.type} Room</div>
            <div class="room-capacity">👥 Max Capacity: ${room.capacity} guests</div>
            <div class="room-price">₹${formatNumber(room.price)}/night</div>
            <button class="btn" onclick="quickBook(${room.id})" ${room.status === 'occupied' ? 'disabled' : ''}>
                ${room.status === 'occupied' ? 'Occupied' : 'Book Now'}
            </button>
        </div>
    `).join('');
}

// ====== Quick Book (prefill form) ======
function quickBook(roomId) {
    const room = rooms.find(r => r.id === roomId);
    if (!room) return;
    showSection('booking');

    const roomTypeEl = document.getElementById('roomType');
    const roomSelectEl = document.getElementById('roomSelect');
    const checkinEl = document.getElementById('checkinDate');
    const checkoutEl = document.getElementById('checkoutDate');

    if (roomTypeEl) roomTypeEl.value = room.type;
    updateAvailableRooms();
    if (roomSelectEl) roomSelectEl.value = roomId;

    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    if (checkinEl) checkinEl.value = today.toISOString().split('T')[0];
    if (checkoutEl) checkoutEl.value = tomorrow.toISOString().split('T')[0];

    calculatePrice();
}

// ====== Update Available Rooms in select ======
function updateAvailableRooms() {
    const roomType = (document.getElementById('roomType') || {}).value;
    const roomSelect = document.getElementById('roomSelect');
    if (!roomSelect) return;

    if (!roomType) {
        roomSelect.innerHTML = '<option value="">First select room type</option>';
        return;
    }

    const availableRooms = rooms.filter(r => r.type === roomType && r.status === 'available');
    if (availableRooms.length === 0) {
        roomSelect.innerHTML = '<option value="">No rooms available</option>';
        return;
    }

    roomSelect.innerHTML = '<option value="">Select an available room</option>' +
        availableRooms.map(r => `<option value="${r.id}">Room ${r.number} - ₹${formatNumber(r.price)}/night (Max: ${r.capacity})</option>`).join('');
}

// ====== Guest validation ======
function validateGuests() {
    const roomId = (document.getElementById('roomSelect') || {}).value;
    if (!roomId) return;
    const room = rooms.find(r => r.id === parseInt(roomId));
    if (!room) return;

    const numAdults = parseInt(document.getElementById('numAdults').value) || 0;
    const numChildren = parseInt(document.getElementById('numChildren').value) || 0;
    if (numAdults + numChildren > room.capacity) {
        showMessage(`This room can accommodate maximum ${room.capacity} guests!`, 'error');
        // adjust children to fit
        document.getElementById('numChildren').value = Math.max(0, room.capacity - numAdults);
        calculatePrice();
    }
}

// ====== Price calculation (shows summary in INR) ======
function calculatePrice() {
    const roomId = (document.getElementById('roomSelect') || {}).value;
    const checkin = (document.getElementById('checkinDate') || {}).value;
    const checkout = (document.getElementById('checkoutDate') || {}).value;
    const numAdults = parseInt(document.getElementById('numAdults').value) || 0;
    const numChildren = parseInt(document.getElementById('numChildren').value) || 0;

    const priceSummaryEl = document.getElementById('priceSummary');
    if (!roomId || !checkin || !checkout) {
        if (priceSummaryEl) priceSummaryEl.style.display = 'none';
        return;
    }

    const room = rooms.find(r => r.id === parseInt(roomId));
    if (!room) {
        if (priceSummaryEl) priceSummaryEl.style.display = 'none';
        return;
    }

    const checkinDate = new Date(checkin);
    const checkoutDate = new Date(checkout);
    if (checkoutDate <= checkinDate) {
        if (priceSummaryEl) priceSummaryEl.style.display = 'none';
        return;
    }

    const nights = Math.max(1, Math.ceil((checkoutDate - checkinDate) / (1000 * 60 * 60 * 24)));
    const roomTotal = room.price * nights;
    const adultTotal = (numAdults > 1 ? (numAdults - 1) : 0) * ADULT_RATE * nights;
    const childTotal = numChildren * CHILD_RATE * nights;
    const subtotal = roomTotal + adultTotal + childTotal;
    const tax = subtotal * TAX_RATE;
    const total = subtotal + tax;

    // Update DOM (INR values)
    setText('roomRate', normalizeCurrencyDisplay(room.price));
    setText('numNights', nights);
    setText('adultCount', numAdults);
    setText('adultRate', ADULT_RATE);
    setText('adultTotal', normalizeCurrencyDisplay(adultTotal));
    setText('childCount', numChildren);
    setText('childRate', CHILD_RATE);
    setText('childTotal', normalizeCurrencyDisplay(childTotal));
    setText('taxAmount', normalizeCurrencyDisplay(tax));
    setText('totalAmount', normalizeCurrencyDisplay(total));

    if (priceSummaryEl) priceSummaryEl.style.display = 'block';
}

// ====== Payment selection ======
// Handles both forms: onclick="selectPayment('credit', this)" and onclick="selectPayment('credit')"
function selectPayment(method, el) {
    // Try to resolve element if not passed using global event (best-effort)
    if (!el) {
        const ev = window.event;
        if (ev) {
            el = ev.currentTarget || (ev.target && ev.target.closest && ev.target.closest('.payment-option'));
        }
    }

    document.querySelectorAll('.payment-option').forEach(opt => opt.classList.remove('selected'));
    if (el && el.classList) el.classList.add('selected');

    const hidden = document.getElementById('paymentMethod');
    if (hidden) hidden.value = method;
    selectedPaymentMethod = method;
}

// ====== Make booking ======
function makeBooking(e) {
    e.preventDefault();

    if (!selectedPaymentMethod) {
        showMessage('Please select a payment method!', 'error');
        return;
    }

    const checkinVal = document.getElementById('checkinDate').value;
    const checkoutVal = document.getElementById('checkoutDate').value;
    const checkinDate = new Date(checkinVal);
    const checkoutDate = new Date(checkoutVal);

    if (checkoutDate <= checkinDate) {
        showMessage('Check-out date must be after check-in date!', 'error');
        return;
    }

    const roomId = parseInt((document.getElementById('roomSelect') || {}).value);
    if (!roomId) {
        showMessage('Please select a room!', 'error');
        return;
    }
    const room = rooms.find(r => r.id === roomId);
    if (!room) {
        showMessage('Selected room not found!', 'error');
        return;
    }

    const numAdults = parseInt(document.getElementById('numAdults').value) || 0;
    const numChildren = parseInt(document.getElementById('numChildren').value) || 0;
    const nights = Math.max(1, Math.ceil((checkoutDate - checkinDate) / (1000 * 60 * 60 * 24)));
    const roomTotal = room.price * nights;
    const adultTotal = (numAdults > 1 ? (numAdults - 1) : 0) * ADULT_RATE * nights;
    const childTotal = numChildren * CHILD_RATE * nights;
    const subtotal = roomTotal + adultTotal + childTotal;
    const tax = subtotal * TAX_RATE;
    const total = subtotal + tax;

    const booking = {
        id: bookingIdCounter++,
        roomId: room.id,
        roomNumber: room.number,
        roomType: room.type,
        guestName: (document.getElementById('guestName') || {}).value || '',
        guestEmail: (document.getElementById('guestEmail') || {}).value || '',
        guestPhone: (document.getElementById('guestPhone') || {}).value || '',
        checkin: checkinVal,
        checkout: checkoutVal,
        numAdults: numAdults,
        numChildren: numChildren,
        totalGuests: numAdults + numChildren,
        nights: nights,
        roomRate: room.price,
        adultCharges: adultTotal,
        childCharges: childTotal,
        subtotal: subtotal,
        tax: tax,
        totalAmount: total,
        paymentMethod: selectedPaymentMethod,
        bookingDate: new Date().toLocaleDateString(),
        bookingTime: new Date().toLocaleTimeString()
    };

    bookings.push(booking);
    room.status = 'occupied';

    showMessage('🎉 Booking confirmed successfully! Sending confirmation email...', 'success');

    // Send confirmation email (non-blocking)
    sendConfirmationEmail(booking);

    // Show receipt modal
    showReceipt(booking);

    // Reset form UI
    e.target.reset();
    selectedPaymentMethod = '';
    document.querySelectorAll('.payment-option').forEach(opt => opt.classList.remove('selected'));
    const priceSummaryEl = document.getElementById('priceSummary');
    if (priceSummaryEl) priceSummaryEl.style.display = 'none';
    const roomSelectEl = document.getElementById('roomSelect');
    if (roomSelectEl) roomSelectEl.innerHTML = '<option value="">First select room type</option>';

    setMinDate();
    renderRooms();
    renderDashboard();
}

// ====== Email: Confirmation ======
function sendConfirmationEmail(booking) {
    if (typeof emailjs === 'undefined') {
        console.warn('EmailJS not loaded - skipping confirmation email.');
        return;
    }

    const paymentMethodName = {
        'credit': 'Credit Card',
        'debit': 'Debit Card',
        'cash': 'Cash',
        'upi': 'UPI'
    };

    const emailParams = {
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        roomType: booking.roomType,
        checkin: booking.checkin,
        checkout: booking.checkout,
    totalAmount: normalizeCurrencyDisplay(booking.totalAmount),
        paymentMethod: paymentMethodName[booking.paymentMethod] || booking.paymentMethod,
        confirmationNumber: `QH${String(booking.id).padStart(6, '0')}`,
        roomNumber: booking.roomNumber,
        nights: booking.nights,
        guests: `${booking.numAdults} Adults, ${booking.numChildren} Children`
    };

    // Ensure you have set EMAILJS_SERVICE_ID and EMAILJS_TEMPLATE_CONFIRM correctly
    if (!EMAILJS_SERVICE_ID || !EMAILJS_TEMPLATE_CONFIRM) {
        console.warn('EmailJS service/template not configured for confirmation email.');
        showMessage('Booking confirmed, but email configuration is missing. Please check settings.', 'error');
        return;
    }

    console.log('sendConfirmationEmail: sending with params:', emailParams);
    if (!emailjs.send) {
        console.error('sendConfirmationEmail: emailjs.send not available on emailjs object');
        showMessage('Email service not available. Check console for details.', 'error');
        return;
    }

    emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_CONFIRM, emailParams)
        .then(response => {
            console.log('EmailJS confirmation sent:', response);
            showMessage('Confirmation email sent.', 'success');
        })
        .catch(error => {
            console.error('EmailJS error (confirmation):', error);
            showMessage('Booking success, but failed to send confirmation email. See console for error.', 'error');
        });
}

// ====== Email: Cancellation ======
function sendCancellationEmail(booking, refundAmount, cancellationFee, cancellationRate) {
    if (typeof emailjs === 'undefined') {
        console.warn('EmailJS not loaded - skipping cancellation email.');
        return;
    }

    if (!EMAILJS_TEMPLATE_CANCELLATION) {
        console.warn('Cancellation template ID not set; not sending cancellation email.');
        showMessage('Cancellation email not configured. Please update JS code.', 'error');
        return;
    }

    const emailParams = {
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        confirmationNumber: `QH${String(booking.id).padStart(6, '0')}`,
        roomNumber: booking.roomNumber,
        checkin: booking.checkin,
    totalAmount: normalizeCurrencyDisplay(booking.totalAmount),
    cancellationFee: normalizeCurrencyDisplay(cancellationFee),
    refundAmount: normalizeCurrencyDisplay(refundAmount),
        cancellationRate: cancellationRate
    };
    console.log('sendCancellationEmail: sending with params:', emailParams);
    if (!emailjs.send) {
        console.error('sendCancellationEmail: emailjs.send not available on emailjs object');
        showMessage('Email service not available. Check console for details.', 'error');
        return;
    }

    emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_CANCELLATION, emailParams)
        .then(response => {
            console.log('EmailJS cancellation sent:', response);
            showMessage('Cancellation email sent.', 'success');
        })
        .catch(error => {
            console.error('EmailJS error (cancellation):', error);
            showMessage('Cancellation processed, but failed to send cancellation email. See console for error.', 'error');
        });
}

// ====== Email Preview (modal) ======
function generateEmailContent(booking, type) {
    // type: 'confirmation' or 'cancellation'
    if (type === 'confirmation') {
        return `
            <div style="font-family:Arial; max-width:640px; margin:0 auto;">
                <div style="background:linear-gradient(135deg,#667eea,#764ba2); color:#fff; padding:20px; text-align:center; border-radius:8px 8px 0 0;">
                    <h2 style="margin:0">🏨 Quirk Hotel</h2>
                    <div>Booking Confirmation</div>
                </div>
                <div style="background:#f9f9f9; padding:20px; border-radius:0 0 8px 8px;">
                    <p>Dear ${booking.guestName},</p>
                    <p>Your booking is confirmed. Details below:</p>
                    <p><strong>Confirmation #:</strong> QH${String(booking.id).padStart(6,'0')}</p>
                    <p><strong>Room:</strong> ${booking.roomNumber} (${booking.roomType})</p>
                    <p><strong>Check-in:</strong> ${booking.checkin} | <strong>Check-out:</strong> ${booking.checkout}</p>
                    <p><strong>Nights:</strong> ${booking.nights} | <strong>Guests:</strong> ${booking.numAdults} Adults, ${booking.numChildren} Children</p>
                    <p><strong>Total Paid:</strong> ${normalizeCurrencyDisplay(booking.totalAmount)}</p>
                    <p>Thanks — we look forward to hosting you!</p>
                </div>
            </div>`;
    } else {
        const daysUntilCheckin = Math.ceil((new Date(booking.checkin) - new Date()) / (1000 * 60 * 60 * 24));
        const cancellationFee = calculateCancellationFee(booking.totalAmount, daysUntilCheckin);
        const refund = booking.totalAmount - cancellationFee;
        return `
            <div style="font-family:Arial; max-width:640px; margin:0 auto;">
                <div style="background:linear-gradient(135deg,#ee0979,#ff6a00); color:#fff; padding:20px; text-align:center; border-radius:8px 8px 0 0;">
                    <h2 style="margin:0">🏨 Quirk Hotel</h2>
                    <div>Cancellation Confirmation</div>
                </div>
                <div style="background:#f9f9f9; padding:20px; border-radius:0 0 8px 8px;">
                    <p>Dear ${booking.guestName},</p>
                    <p>Your booking has been cancelled.</p>
                    <p><strong>Confirmation #:</strong> QH${String(booking.id).padStart(6,'0')}</p>
                    <p><strong>Original Amount:</strong> ${normalizeCurrencyDisplay(booking.totalAmount)}</p>
                    <p><strong>Cancellation Fee (${getCancellationRate(daysUntilCheckin)}%):</strong> ${normalizeCurrencyDisplay(cancellationFee)}</p>
                    <p><strong>Refund:</strong> ${normalizeCurrencyDisplay(refund)}</p>
                </div>
            </div>`;
    }
}

function showEmailPreviewById(bookingId, type) {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) return;
    const emailPreview = document.getElementById('emailPreview');
    if (!emailPreview) return;
    emailPreview.innerHTML = generateEmailContent(booking, type);
    document.getElementById('emailModal').classList.add('show');
}
function closeEmailModal() {
    document.getElementById('emailModal').classList.remove('show');
}
function sendEmailPreview() {
    showMessage('📧 Preview closed. Real email is sent automatically if configured.', 'success');
    closeEmailModal();
}

// ====== Cancellation logic ======
function calculateCancellationFee(totalAmount, daysUntilCheckin) {
    if (daysUntilCheckin > 7) return totalAmount * 0.10;
    if (daysUntilCheckin >= 3) return totalAmount * 0.25;
    if (daysUntilCheckin >= 1) return totalAmount * 0.50;
    return totalAmount; // no refund same day
}
function getCancellationRate(daysUntilCheckin) {
    if (daysUntilCheckin > 7) return 10;
    if (daysUntilCheckin >= 3) return 25;
    if (daysUntilCheckin >= 1) return 50;
    return 100;
}

function showCancellationModal(bookingId) {
    const booking = bookings.find(b => b.id === bookingId);
    if (!booking) return;

    const daysUntil = Math.ceil((new Date(booking.checkin) - new Date()) / (1000 * 60 * 60 * 24));
    const cancellationFee = calculateCancellationFee(booking.totalAmount, daysUntil);
    const refundAmount = booking.totalAmount - cancellationFee;
    const cancellationRate = getCancellationRate(daysUntil);

    pendingCancellationId = bookingId;

    console.log('showCancellationModal: pendingCancellationId set to', pendingCancellationId);

    const details = document.getElementById('cancellationDetails');
    if (!details) {
        console.error('showCancellationModal: #cancellationDetails element not found');
        showMessage('UI error: cancellation dialog not available. Please refresh the page.', 'error');
        return;
    }
    details.innerHTML = `
        <div style="background:#fff5e6; padding:15px; border-radius:8px; margin-bottom:10px;">
            <p><strong>Booking ID:</strong> QH${String(booking.id).padStart(6,'0')}</p>
            <p><strong>Guest:</strong> ${booking.guestName}</p>
            <p><strong>Room:</strong> ${booking.roomNumber} (${booking.roomType})</p>
            <p><strong>Check-in:</strong> ${booking.checkin} (${daysUntil} days)</p>
        </div>
        <div style="background:#ffe6e6; padding:15px; border-radius:8px;">
            <p><strong>Original Amount:</strong> ${normalizeCurrencyDisplay(booking.totalAmount)}</p>
            <p><strong>Cancellation Fee (${cancellationRate}%):</strong> ${normalizeCurrencyDisplay(cancellationFee)}</p>
            <p><strong>Refund Amount:</strong> <span style="color:green;">${normalizeCurrencyDisplay(refundAmount)}</span></p>
        </div>
    `;
    const modalEl = document.getElementById('cancellationModal');
    if (!modalEl) {
        console.error('showCancellationModal: #cancellationModal element not found');
        showMessage('UI error: cancellation dialog not available. Please refresh the page.', 'error');
        return;
    }
    modalEl.classList.add('show');
}
function closeCancellationModal() {
    const modalEl = document.getElementById('cancellationModal');
    if (modalEl && modalEl.classList) modalEl.classList.remove('show');
    pendingCancellationId = null;
    console.log('closeCancellationModal: pendingCancellationId cleared');
}

function confirmCancellation() {
    if (!pendingCancellationId) {
        console.warn('confirmCancellation called but no pendingCancellationId set');
        showMessage('No booking selected for cancellation.', 'error');
        return;
    }

    const idx = bookings.findIndex(b => b.id === pendingCancellationId);
    if (idx === -1) {
        console.error('confirmCancellation: booking not found for id', pendingCancellationId);
        showMessage('Selected booking not found. It may have been already cancelled.', 'error');
        pendingCancellationId = null;
        closeCancellationModal();
        renderBookings();
        return;
    }

    const booking = bookings[idx];
    try {
        const room = rooms.find(r => r.id === booking.roomId);
        if (room) room.status = 'available';

        const daysUntil = Math.ceil((new Date(booking.checkin) - new Date()) / (1000 * 60 * 60 * 24));
        const cancellationFee = calculateCancellationFee(booking.totalAmount, daysUntil);
        const refundAmount = booking.totalAmount - cancellationFee;
        const cancellationRate = getCancellationRate(daysUntil);

        // remove booking
        bookings.splice(idx, 1);

    closeCancellationModal();
    showMessage(`✅ Booking cancelled. Refund of ${normalizeCurrencyDisplay(refundAmount)} will be processed.`, 'success');

        // attempt to send cancellation email (if template configured)
        sendCancellationEmail(booking, refundAmount, cancellationFee, cancellationRate);

        renderBookings();
        renderRooms();
        renderDashboard();
        console.log('confirmCancellation: booking', booking.id, 'cancelled successfully');
    } catch (err) {
        console.error('confirmCancellation error:', err);
        showMessage('An error occurred while cancelling the booking. Check console for details.', 'error');
    } finally {
        pendingCancellationId = null;
    }
}

// ====== Receipt (modal) ======
function showReceipt(booking) {
    const receiptDetails = document.getElementById('receiptDetails');
    if (!receiptDetails) return;

    receiptDetails.innerHTML = `
        <div class="receipt-row"><strong>Receipt No:</strong> <span>QH${String(booking.id).padStart(6,'0')}</span></div>
        <div class="receipt-row"><strong>Date:</strong> <span>${booking.bookingDate} ${booking.bookingTime}</span></div>
        <hr style="margin:10px 0;border:1px solid #eee;">
        <div class="receipt-row"><strong>Guest:</strong> <span>${booking.guestName}</span></div>
        <div class="receipt-row"><strong>Email:</strong> <span>${booking.guestEmail}</span></div>
        <div class="receipt-row"><strong>Phone:</strong> <span>${booking.guestPhone}</span></div>
        <hr style="margin:10px 0;border:1px solid #eee;">
        <div class="receipt-row"><strong>Room:</strong> <span>${booking.roomNumber} (${booking.roomType})</span></div>
        <div class="receipt-row"><strong>Check-in:</strong> <span>${booking.checkin}</span></div>
        <div class="receipt-row"><strong>Check-out:</strong> <span>${booking.checkout}</span></div>
        <div class="receipt-row"><strong>Nights:</strong> <span>${booking.nights}</span></div>
        <div class="receipt-row"><strong>Adults:</strong> <span>${booking.numAdults}</span></div>
        <div class="receipt-row"><strong>Children:</strong> <span>${booking.numChildren}</span></div>
        <hr style="margin:10px 0;border:1px solid #eee;">
    <div class="receipt-row"><strong>Room Charges:</strong> <span>${normalizeCurrencyDisplay(booking.roomRate * booking.nights)}</span></div>
    <div class="receipt-row"><strong>Adult Charges:</strong> <span>${normalizeCurrencyDisplay(booking.adultCharges)}</span></div>
    <div class="receipt-row"><strong>Child Charges:</strong> <span>${normalizeCurrencyDisplay(booking.childCharges)}</span></div>
    <div class="receipt-row"><strong>Tax (10%):</strong> <span>${normalizeCurrencyDisplay(booking.tax)}</span></div>
    <div class="receipt-row total"><strong>Total Paid:</strong> <span>${normalizeCurrencyDisplay(booking.totalAmount)}</span></div>
        <hr style="margin:10px 0;border:1px solid #eee;">
        <div class="receipt-row"><strong>Payment Method:</strong> <span>${booking.paymentMethod.toUpperCase()}</span></div>
        <div style="text-align:center; margin-top:12px; color:#666;">Thank you for choosing Quirk Hotel!</div>
    `;

    document.getElementById('receiptModal').classList.add('show');
}
function closeReceipt() {
    document.getElementById('receiptModal').classList.remove('show');
}
function printReceipt() {
    const receiptContent = document.getElementById('receiptContent').innerHTML;
    const w = window.open('', '', 'height=700,width=900');
    w.document.write('<html><head><title>Receipt</title>');
    w.document.write('<style>body{font-family:Arial;padding:20px;} .receipt-row{display:flex;justify-content:space-between;margin:8px 0;} .total{font-weight:bold;font-size:18px;border-top:1px solid #000;padding-top:10px;}</style>');
    w.document.write('</head><body>');
    w.document.write(receiptContent);
    w.document.write('</body></html>');
    w.document.close();
    w.print();
}

// ====== Bookings list render ======
function renderBookings() {
    const list = document.getElementById('bookingsList');
    if (!list) return;

    if (bookings.length === 0) {
        list.innerHTML = '<p style="text-align:center;color:#666;">No bookings yet.</p>';
        return;
    }

    list.innerHTML = bookings.map(b => `
        <div class="booking-item">
            <div class="booking-header">
                <span class="booking-id">Booking #QH${String(b.id).padStart(6,'0')} - ${escapeHtml(b.guestName)}</span>
            </div>
            <div class="booking-details">
                <div class="detail-item"><span class="detail-label">Room:</span> ${b.roomNumber} (${b.roomType})</div>
                <div class="detail-item"><span class="detail-label">Check-in:</span> ${b.checkin}</div>
                <div class="detail-item"><span class="detail-label">Check-out:</span> ${b.checkout}</div>
                <div class="detail-item"><span class="detail-label">Guests:</span> ${b.numAdults} Adults, ${b.numChildren} Children</div>
                <div class="detail-item"><span class="detail-label">Email:</span> ${escapeHtml(b.guestEmail)}</div>
                <div class="detail-item"><span class="detail-label">Phone:</span> ${escapeHtml(b.guestPhone)}</div>
                <div class="detail-item"><span class="detail-label">Total Amount:</span> ${normalizeCurrencyDisplay(b.totalAmount)}</div>
            </div>
            <div class="action-buttons">
                <button class="receipt-btn" onclick="showReceiptById(${b.id})">📄 View Receipt</button>
                <button class="email-btn" onclick="showEmailPreviewById(${b.id}, 'confirmation')">📧 View Email</button>
                <button class="cancel-btn" onclick="showCancellationModal(${b.id})">❌ Cancel Booking</button>
            </div>
        </div>
    `).join('');
}

function showReceiptById(id) {
    const booking = bookings.find(b => b.id === id);
    if (!booking) return;
    showReceipt(booking);
}

// ====== Dashboard ======
function renderDashboard() {
    const available = rooms.filter(r => r.status === 'available').length;
    const occupied  = rooms.filter(r => r.status === 'occupied').length;

    setText('totalRooms', rooms.length);
    setText('availableRooms', available);
    setText('occupiedRooms', occupied);
    setText('totalBookings', bookings.length);

    const dashboardGrid = document.getElementById('dashboardRooms');
    if (!dashboardGrid) return;

    dashboardGrid.innerHTML = rooms.map(room => `
        <div class="room-card ${room.status}">
            <div class="room-header">
                <div class="room-number">Room ${room.number}</div>
                <span class="status-badge">${room.status.toUpperCase()}</span>
            </div>
            <div class="room-type">${room.type} Room</div>
            <div class="room-capacity">👥 Max: ${room.capacity} guests</div>
            <div class="room-price">₹${formatNumber(room.price)}/night</div>
        </div>
    `).join('');
}

// ====== Helpers ======
function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
}
function showMessage(text, type = 'success') {
    const msg = document.getElementById('message');
    if (!msg) return;
    msg.textContent = text;
    msg.className = `message ${type} show`;
    setTimeout(() => {
        if (msg.textContent === text) msg.classList.remove('show');
    }, 5000);
}
function formatNumber(n) {
    // Format with commas, accepts numbers or numeric strings
    const num = Number(n);
    if (isNaN(num)) return n;
    return num.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
/**
 * Normalize currency display: strip any leading currency symbols (like $)
 * and return a string prefixed with the Indian rupee sign only.
 */
function normalizeCurrencyDisplay(value) {
    if (value === null || value === undefined) return '₹0';
    // Convert to string and remove any non-numeric chars except dot and minus
    const cleaned = String(value).replace(/[^0-9.-]+/g, '');
    const num = Number(cleaned);
    if (isNaN(num)) return `₹${String(value)}`;
    // Keep two decimals when relevant
    return `₹${formatNumber(Number(num).toFixed(2))}`;
}
function escapeHtml(s) {
    if (!s) return '';
    return s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
