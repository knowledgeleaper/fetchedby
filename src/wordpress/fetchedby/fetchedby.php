<?php
/**
 * Plugin Name:       FetchedBy
 * Plugin URI:        https://fetchedby.com/docs/wordpress
 * Description:       Analytics that separates people from AI assistants, crawlers and bots, including AI fetchers that never run JavaScript.
 * Version:           1.1.1
 * Requires at least: 5.6
 * Requires PHP:      7.4
 * Author:            DecaData
 * Author URI:        https://fetchedby.com
 * License:           MIT
 * License URI:       https://opensource.org/licenses/MIT
 * Text Domain:       fetchedby
 */

if (!defined('ABSPATH')) {
	exit;
}

const FETCHEDBY_VERSION = '1.1.1';

require_once __DIR__ . '/includes/settings.php';
require_once __DIR__ . '/includes/visitor.php';
require_once __DIR__ . '/includes/link-tags.php';
require_once __DIR__ . '/includes/page-tags.php';
require_once __DIR__ . '/includes/server-event.php';
require_once __DIR__ . '/includes/settings-page.php';
