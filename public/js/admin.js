/**
 * Smart Parking - Admin Login Logic
 * Handles error display from OAuth callbacks
 */
(function () {
    'use strict';

    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    const email = params.get('email');
    const errorAlert = document.getElementById('errorAlert');
    const errorMessage = document.getElementById('errorMessage');

    if (error && errorAlert) {
        errorAlert.style.display = 'flex';
        switch (error) {
            case 'unauthorized':
                errorMessage.textContent = `Access denied. ${email ? `"${email}" is` : 'This account is'} not authorized as admin.`;
                break;
            case 'auth_failed':
                errorMessage.textContent = 'Authentication failed. Please try again.';
                break;
            case 'no_code':
                errorMessage.textContent = 'Invalid authentication response. Please try again.';
                break;
            default:
                errorMessage.textContent = 'An error occurred. Please try again.';
        }
    }

    // Check if already authenticated
    fetch('/auth/status')
        .then(r => r.json())
        .then(data => {
            if (data.authenticated) {
                window.location.href = '/admin/dashboard';
            }
        })
        .catch(() => {});
})();
