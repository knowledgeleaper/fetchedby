<?php
if (!defined('ABSPATH')) {
	exit;
}

const FETCHEDBY_DEFAULT_ENDPOINT = 'https://fetchedby.com';

function fetchedby_settings() {
	$endpoint = rtrim((string) get_option('fetchedby_endpoint', FETCHEDBY_DEFAULT_ENDPOINT), '/');
	return array(
		'site_id'       => trim((string) get_option('fetchedby_site_id', '')),
		'ingest_key'    => trim((string) get_option('fetchedby_ingest_key', '')),
		'endpoint'      => $endpoint !== '' ? $endpoint : FETCHEDBY_DEFAULT_ENDPOINT,
		'server_events' => get_option('fetchedby_server_events', '1') === '1',
	);
}

function fetchedby_is_configured() {
	return fetchedby_settings()['site_id'] !== '';
}

// The trace ties this request's server-side event to the page script's event, so one visit is counted once
function fetchedby_trace_id() {
	static $trace_id = null;
	if ($trace_id === null) {
		$trace_id = wp_generate_uuid4();
	}
	return $trace_id;
}
