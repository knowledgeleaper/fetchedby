<?php
if (!defined('ABSPATH')) {
	exit;
}

add_action('wp_head', 'fetchedby_print_page_tags', 1);

function fetchedby_print_page_tags() {
	$settings = fetchedby_settings();
	if ($settings['site_id'] === '' || !fetchedby_is_counted_request()) {
		return;
	}
	$ingest = $settings['endpoint'] . '/api/ingest';
	if ($settings['ingest_key'] !== '') {
		$ingest .= '?key=' . rawurlencode($settings['ingest_key']);
	}
	if ($settings['server_events']) {
		printf("<meta name=\"agentpulse-trace\" content=\"%s\">\n", esc_attr(fetchedby_trace_id()));
	}
	printf(
		"<script defer src=\"%s\" data-site=\"%s\" data-endpoint=\"%s\"></script>\n",
		esc_url($settings['endpoint'] . '/tracker.js'),
		esc_attr($settings['site_id']),
		esc_url($ingest)
	);
}
