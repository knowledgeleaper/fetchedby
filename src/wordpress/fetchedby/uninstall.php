<?php
if (!defined('WP_UNINSTALL_PLUGIN')) {
	exit;
}

foreach (array('fetchedby_site_id', 'fetchedby_ingest_key', 'fetchedby_endpoint', 'fetchedby_server_events') as $option) {
	delete_option($option);
}
