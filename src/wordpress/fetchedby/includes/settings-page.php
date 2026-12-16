<?php
if (!defined('ABSPATH')) {
	exit;
}

add_action('admin_init', 'fetchedby_register_settings');
add_action('admin_menu', 'fetchedby_add_settings_page');
add_action('admin_notices', 'fetchedby_setup_notice');
add_filter('plugin_action_links_' . plugin_basename(dirname(__DIR__) . '/fetchedby.php'), 'fetchedby_settings_link');

function fetchedby_register_settings() {
	register_setting('fetchedby', 'fetchedby_site_id', array('sanitize_callback' => 'sanitize_text_field', 'default' => ''));
	register_setting('fetchedby', 'fetchedby_ingest_key', array('sanitize_callback' => 'sanitize_text_field', 'default' => ''));
	register_setting('fetchedby', 'fetchedby_endpoint', array('sanitize_callback' => 'esc_url_raw', 'default' => FETCHEDBY_DEFAULT_ENDPOINT));
	register_setting('fetchedby', 'fetchedby_server_events', array('sanitize_callback' => 'fetchedby_checkbox_value', 'default' => '1'));
}

function fetchedby_checkbox_value($value) {
	return $value === '1' ? '1' : '0';
}

function fetchedby_add_settings_page() {
	add_options_page('FetchedBy', 'FetchedBy', 'manage_options', 'fetchedby', 'fetchedby_render_settings_page');
}

function fetchedby_settings_link($links) {
	array_unshift($links, sprintf('<a href="%s">%s</a>', esc_url(admin_url('options-general.php?page=fetchedby')), esc_html__('Settings', 'fetchedby')));
	return $links;
}

function fetchedby_setup_notice() {
	$screen = get_current_screen();
	if (fetchedby_is_configured() || !current_user_can('manage_options') || !$screen || $screen->id !== 'plugins') {
		return;
	}
	printf(
		'<div class="notice notice-info"><p>%s <a href="%s">%s</a></p></div>',
		esc_html__('FetchedBy is installed but not counting yet.', 'fetchedby'),
		esc_url(admin_url('options-general.php?page=fetchedby')),
		esc_html__('Add your site ID', 'fetchedby')
	);
}

function fetchedby_render_settings_page() {
	if (!current_user_can('manage_options')) {
		return;
	}
	$settings = fetchedby_settings();
	?>
	<div class="wrap">
		<h1>FetchedBy</h1>
		<p><?php esc_html_e('FetchedBy labels every visit as a person, an AI assistant, a search or training crawler, a browser agent or another bot. Your figures appear in your FetchedBy dashboard.', 'fetchedby'); ?></p>
		<form method="post" action="options.php">
			<?php settings_fields('fetchedby'); ?>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><label for="fetchedby_site_id"><?php esc_html_e('Site ID', 'fetchedby'); ?></label></th>
					<td>
						<input name="fetchedby_site_id" id="fetchedby_site_id" type="text" class="regular-text" value="<?php echo esc_attr($settings['site_id']); ?>">
						<p class="description"><?php esc_html_e('Shown in your FetchedBy dashboard next to the site. No ID yet? Start a free 14-day trial at fetchedby.com/try.', 'fetchedby'); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="fetchedby_ingest_key"><?php esc_html_e('Ingest key (optional)', 'fetchedby'); ?></label></th>
					<td>
						<input name="fetchedby_ingest_key" id="fetchedby_ingest_key" type="text" class="regular-text" value="<?php echo esc_attr($settings['ingest_key']); ?>">
						<p class="description"><?php esc_html_e('Only needed if you set one for this site in FetchedBy.', 'fetchedby'); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e('AI fetchers', 'fetchedby'); ?></th>
					<td>
						<label><input name="fetchedby_server_events" type="checkbox" value="1" <?php checked($settings['server_events']); ?>> <?php esc_html_e('Also count visits from the server', 'fetchedby'); ?></label>
						<p class="description"><?php esc_html_e('ChatGPT, Perplexity and most AI fetchers never run JavaScript, so only the server sees them. Pages served from a full-page cache skip WordPress and are counted by the page script alone.', 'fetchedby'); ?></p>
					</td>
				</tr>
				<tr>
					<th scope="row"><label for="fetchedby_endpoint"><?php esc_html_e('Server address', 'fetchedby'); ?></label></th>
					<td>
						<input name="fetchedby_endpoint" id="fetchedby_endpoint" type="url" class="regular-text" value="<?php echo esc_attr($settings['endpoint']); ?>">
						<p class="description"><?php esc_html_e('Leave as is unless you run FetchedBy on your own server.', 'fetchedby'); ?></p>
					</td>
				</tr>
			</table>
			<?php submit_button(); ?>
		</form>
	</div>
	<?php
}
