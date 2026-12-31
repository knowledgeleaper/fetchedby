<?php
if (!defined('ABSPATH')) {
	exit;
}

add_action('shutdown', 'fetchedby_send_server_event', PHP_INT_MAX);

function fetchedby_send_server_event() {
	$settings = fetchedby_settings();
	if ($settings['site_id'] === '' || !$settings['server_events'] || !fetchedby_is_counted_request()) {
		return;
	}
	$method = strtoupper((string) fetchedby_request_value('REQUEST_METHOD'));
	if ($method !== 'GET' && $method !== 'HEAD') {
		return;
	}
	$event = fetchedby_server_event($settings['site_id'], $method);
	// Hand the page to the visitor first, so reporting the visit never slows it down
	$flushed = function_exists('fastcgi_finish_request') && fastcgi_finish_request();
	$headers = array('content-type' => 'application/json');
	if ($settings['ingest_key'] !== '') {
		$headers['x-ingest-key'] = $settings['ingest_key'];
	}
	wp_remote_post(
		$settings['endpoint'] . '/api/ingest',
		array(
			'blocking' => $flushed,
			'timeout'  => $flushed ? 3 : 0.5,
			'headers'  => $headers,
			'body'     => wp_json_encode($event),
		)
	);
}

function fetchedby_server_event($site_id, $method) {
	$event = array(
		'siteId'       => $site_id,
		'traceId'      => fetchedby_trace_id(),
		'surface'      => 'http_edge',
		'eventName'    => 'pageview',
		'path'         => fetchedby_without_private_query(fetchedby_request_value('REQUEST_URI') ?? '/'),
		'referrer'     => fetchedby_without_private_query(fetchedby_request_value('HTTP_REFERER')),
		'userAgent'    => fetchedby_request_value('HTTP_USER_AGENT'),
		'ip'           => fetchedby_visitor_ip(),
		'acceptHeader' => fetchedby_request_value('HTTP_ACCEPT'),
		'statusCode'   => http_response_code() ?: 200,
		'props'        => array('method' => $method),
	);
	$started = fetchedby_request_value('REQUEST_TIME_FLOAT');
	if ($started !== null && is_numeric($started)) {
		$event['durationMs'] = (int) round((microtime(true) - (float) $started) * 1000);
	}
	// Every current browser sends these; a "browser" without them is a program posing as one
	$mode = fetchedby_request_value('HTTP_SEC_FETCH_MODE');
	$dest = fetchedby_request_value('HTTP_SEC_FETCH_DEST');
	$event['behavior'] = array('secFetch' => array('mode' => $mode, 'dest' => $dest));
	return array_filter($event, static function ($value) {
		return $value !== null;
	});
}
