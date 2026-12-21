<?php
if (!defined('ABSPATH')) {
	exit;
}

// Not sanitize_text_field: it strips the %XX escapes that campaign links rely on. Control characters are removed and
// the value is only ever sent as JSON to the FetchedBy server, never printed or stored by WordPress.
function fetchedby_request_value($key) {
	if (!isset($_SERVER[$key])) {
		return null;
	}
	// phpcs:ignore WordPress.Security.ValidatedSanitizedInput.InputNotSanitized -- cleaned on the next line, see above
	$raw   = wp_unslash((string) $_SERVER[$key]);
	$value = preg_replace('/[\x00-\x1F\x7F]/', '', $raw);
	return $value === '' ? null : substr($value, 0, 2048);
}

function fetchedby_is_public_ip($ip) {
	return (bool) filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
}

// Forwarded addresses are only believed from a proxy the site sits behind, or a visitor could pose as an AI company's network
function fetchedby_visitor_ip() {
	$remote = fetchedby_request_value('REMOTE_ADDR');
	$cloudflare = fetchedby_request_value('HTTP_CF_CONNECTING_IP');
	if ($cloudflare && fetchedby_request_value('HTTP_CF_RAY') && fetchedby_is_public_ip($cloudflare)) {
		return $cloudflare;
	}
	$forwarded = fetchedby_request_value('HTTP_X_FORWARDED_FOR');
	if ($forwarded && $remote && !fetchedby_is_public_ip($remote)) {
		$first = trim(explode(',', $forwarded)[0]);
		if (fetchedby_is_public_ip($first)) {
			return $first;
		}
	}
	return $remote;
}

function fetchedby_is_counted_request() {
	if (is_admin() || wp_doing_ajax() || wp_doing_cron()) {
		return false;
	}
	if ((defined('REST_REQUEST') && REST_REQUEST) || (defined('XMLRPC_REQUEST') && XMLRPC_REQUEST) || (defined('WP_CLI') && WP_CLI)) {
		return false;
	}
	return !current_user_can('edit_posts');
}
