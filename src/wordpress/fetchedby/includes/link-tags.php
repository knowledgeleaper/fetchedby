<?php
if (!defined('ABSPATH')) {
	exit;
}

// Only the campaign tags FetchedBy reports on leave the site. Anything else in a query string, such as a password
// reset key, a login name, a token or a nonce, is dropped.
function fetchedby_is_link_tag($name) {
	static $tags = array('utm', 'ref', 'source', 'rdt_cid', 'fbclid', 'gclid', 'gbraid', 'wbraid', 'msclkid', 'ttclid', 'twclid', 'li_fat_id');
	return strpos($name, 'utm_') === 0 || in_array($name, $tags, true);
}

function fetchedby_link_tags_query($query) {
	$kept = array();
	foreach (explode('&', (string) $query) as $pair) {
		$name = strtolower(rawurldecode(explode('=', $pair, 2)[0]));
		if ($name !== '' && fetchedby_is_link_tag($name)) {
			$kept[] = $pair;
		}
	}
	return implode('&', $kept);
}

// For a path ("/page?x=1") or a full address ("https://example.com/page?x=1"); the fragment is always dropped
function fetchedby_without_private_query($url) {
	if ($url === null || $url === '') {
		return $url;
	}
	$url   = explode('#', $url, 2)[0];
	$parts = explode('?', $url, 2);
	$query = isset($parts[1]) ? fetchedby_link_tags_query($parts[1]) : '';
	return $query === '' ? $parts[0] : $parts[0] . '?' . $query;
}
