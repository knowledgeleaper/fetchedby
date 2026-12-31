<?php
if (!defined('ABSPATH')) {
	exit;
}

add_action('wp_enqueue_scripts', 'fetchedby_enqueue_tracker');
add_action('wp_head', 'fetchedby_print_trace_meta', 1);
add_filter('script_loader_tag', 'fetchedby_tracker_attributes', 10, 2);

function fetchedby_tracker_wanted() {
	return fetchedby_is_configured() && fetchedby_is_counted_request();
}

// The tracker is FetchedBy's service script, loaded from the FetchedBy server the site reports to
function fetchedby_enqueue_tracker() {
	if (!fetchedby_tracker_wanted()) {
		return;
	}
	$settings = fetchedby_settings();
	wp_enqueue_script('fetchedby-tracker', $settings['endpoint'] . '/tracker.js', array(), FETCHEDBY_VERSION, array('strategy' => 'defer', 'in_footer' => false));
}

function fetchedby_tracker_attributes($tag, $handle) {
	if ($handle !== 'fetchedby-tracker') {
		return $tag;
	}
	$settings = fetchedby_settings();
	$ingest = $settings['endpoint'] . '/api/ingest';
	if ($settings['ingest_key'] !== '') {
		$ingest .= '?key=' . rawurlencode($settings['ingest_key']);
	}
	// The page script reports this path instead of the address bar, so a key in the address never leaves the site
	$path = fetchedby_without_private_query(fetchedby_request_value('REQUEST_URI') ?? '/');
	$attributes = sprintf(' data-site="%s" data-endpoint="%s" data-path="%s" data-query="tags"', esc_attr($settings['site_id']), esc_url($ingest), esc_attr($path));
	if (strpos($tag, ' defer') === false) {
		$attributes .= ' defer';
	}
	return preg_replace('/<script\b/', '<script' . $attributes, $tag, 1);
}

function fetchedby_print_trace_meta() {
	if (!fetchedby_tracker_wanted() || !fetchedby_settings()['server_events']) {
		return;
	}
	printf("<meta name=\"agentpulse-trace\" content=\"%s\">\n", esc_attr(fetchedby_trace_id()));
}
