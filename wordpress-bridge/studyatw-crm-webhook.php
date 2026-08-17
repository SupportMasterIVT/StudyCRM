<?php
/**
 * Plugin Name: StudyATW CRM Webhook Bridge
 * Description: Sends lead data to the StudyATW CRM lead-ingestion webhook.
 * Version: 2.6.0
 *
 * studyatw.com does NOT use a form-builder plugin (no Contact Form 7, no WPForms) —
 * every form on the site is hand-coded (raw HTML + custom PHP handling the submission).
 * That means there is no shared plugin hook to attach to. Instead, this file defines
 * ONE reusable function, studyatw_crm_send_lead(), and each custom form's existing
 * PHP handler calls it directly — one line added wherever that form currently does its
 * own thing (send a notification email, save to a table, etc.). See the three example
 * patterns at the bottom for the common ways a hand-coded form's submission is wired up
 * in WordPress — find which one matches how each real form is built, then add the one
 * line shown, right after the form's own existing processing code.
 *
 * Set the STUDYATW_CRM_WEBHOOK_API_KEY constant below (or move it into wp-config.php)
 * before activating.
 *
 * 2026-08-06 — backend is live on Render, no custom domain yet.
 * STUDYATW_CRM_WEBHOOK_URL now points at the real, confirmed-working Render URL
 * (verified live: /api/health returns 200, /api/webhooks/wordpress correctly 401s
 * without a key). No `api.studyatw.com` yet — that custom domain is deferred; when
 * it's added later (07_DEPLOYMENT_PLAN.md Phase 4), this one constant is the only
 * thing that needs to change.
 */

define( 'STUDYATW_CRM_WEBHOOK_URL', 'https://studyatw-crm.onrender.com/api/webhooks/wordpress' );
define( 'STUDYATW_CRM_WEBHOOK_API_KEY', 'REPLACE_WITH_WEBHOOK_API_KEY' ); // must match WEBHOOK_API_KEY on Render

/**
 * Call this directly from inside each form's own submission-handling code.
 *
 * @param array $data {
 *   @type string $name     Required.
 *   @type string $email    Required.
 *   @type string $phone    Optional.
 *   @type string $formName Which form this came from, e.g. "Free Consultation Form" —
 *                          shows up in the CRM's activity log, helps tell forms apart
 *                          in Reports later even though they all share source 'wordpress_form'.
 *   @type bool   $consent  Required. Pass the form's own consent-checkbox value through
 *                          directly (e.g. isset($_POST['consent_checkbox'])) — never
 *                          hardcode true regardless of the checkbox, since that would
 *                          record consent that was never actually given. The CRM
 *                          rejects the request outright (HTTP 400) without this.
 *
 *   -- Everything below is OPTIONAL, added 2026-08-07 for the richer enquiry form.
 *      Only send what a given form actually collects — omit the rest entirely,
 *      don't send empty strings for fields the form doesn't have.
 *   @type string $dob                          Date of birth, any parseable date format.
 *   @type string $gender
 *   @type string $altPhone                     Alternative mobile number.
 *   @type string $preferredDegree              Raw option text is fine, e.g. "Bachelor's / UG" —
 *                                               the CRM normalizes it, no mapping needed here.
 *   @type string $specialization
 *   @type string $targetCountry1
 *   @type string[] $additionalTargetCountries   Any further countries beyond targetCountry1, if
 *                                               the form lets a student pick more than one.
 *   @type string $targetIntake
 *   @type string $budgetRange
 *   @type string $tenthMarks
 *   @type string $tenthBoard
 *   @type int    $tenthPassingYear
 *   @type string $twelfthMarks
 *   @type string $twelfthBoard
 *   @type int    $twelfthPassingYear
 *   @type string $preferredCounsellingDateTime Any parseable date/time format.
 *   @type string $notes                        Free text, e.g. a "Questions or Doubts" field.
 * }
 */
function studyatw_crm_send_lead( array $data ) {
	$payload = array(
		'name'     => sanitize_text_field( $data['name'] ?? '' ),
		'email'    => sanitize_email( $data['email'] ?? '' ),
		'phone'    => sanitize_text_field( $data['phone'] ?? '' ),
		'formName' => sanitize_text_field( $data['formName'] ?? '' ),
		'source'   => 'wordpress_form',
		'consent'  => ! empty( $data['consent'] ),
	);

	// Optional rich-profile fields — only added to the payload if actually present,
	// so a simple form (just name/email/phone) sends exactly the same minimal
	// payload it always has.
	$optional_fields = array(
		'dob', 'gender', 'altPhone', 'preferredDegree', 'specialization',
		'targetCountry1', 'targetIntake', 'budgetRange',
		'tenthMarks', 'tenthBoard', 'tenthPassingYear',
		'twelfthMarks', 'twelfthBoard', 'twelfthPassingYear',
		'preferredCounsellingDateTime', 'notes',
	);
	foreach ( $optional_fields as $field ) {
		if ( ! empty( $data[ $field ] ) ) {
			$payload[ $field ] = sanitize_text_field( $data[ $field ] );
		}
	}

	// Array field — handled separately from the loop above since sanitize_text_field()
	// only works on strings. Accepts either a PHP array (preferred, for a multi-select
	// field) or a single string (normalized to a one-item array on the CRM side).
	if ( ! empty( $data['additionalTargetCountries'] ) ) {
		if ( is_array( $data['additionalTargetCountries'] ) ) {
			$payload['additionalTargetCountries'] = array_map( 'sanitize_text_field', $data['additionalTargetCountries'] );
		} else {
			$payload['additionalTargetCountries'] = sanitize_text_field( $data['additionalTargetCountries'] );
		}
	}

	if ( empty( $payload['name'] ) || empty( $payload['email'] ) ) {
		return null; // Let Express-side validation be the source of truth otherwise; this just avoids a pointless request.
	}

	// 2026-08-07 — return the actual result instead of discarding it. A caller
	// wrapping this in `$result = studyatw_crm_send_lead(...); if (is_wp_error($result))`
	// (the real-world pattern the actual form handlers use) previously could never
	// detect a failure — wp_remote_post()'s return value was never passed back, so
	// `$result` was always null and `is_wp_error(null)` is always false. That
	// silently defeated any error-checking code calling this function, regardless of
	// whether the webhook call itself actually succeeded or failed.
	return wp_remote_post(
		STUDYATW_CRM_WEBHOOK_URL,
		array(
			'headers' => array(
				'Content-Type' => 'application/json',
				'X-Api-Key'    => STUDYATW_CRM_WEBHOOK_API_KEY,
			),
			'body'    => wp_json_encode( $payload ),
			'timeout' => 10,
		)
	);
}

/**
 * ─────────────────────────────────────────────────────────────────────────
 * EXAMPLE INTEGRATION PATTERNS — pick whichever matches how a given form is
 * actually built, then add the ONE studyatw_crm_send_lead() call. Delete the
 * two you don't need; none of this runs on its own until wired into a real
 * form handler below.
 * ─────────────────────────────────────────────────────────────────────────
 */

// Pattern 1 — form posts to admin-post.php (a common way to handle a custom
// form without a plugin): add_action('admin_post_{action}', ...) is already
// somewhere in the theme/snippets. Add the send call inside that existing
// function, right after it does its own processing:
/*
add_action( 'admin_post_studyatw_consultation_form', 'handle_studyatw_consultation_form' );
add_action( 'admin_post_nopriv_studyatw_consultation_form', 'handle_studyatw_consultation_form' );
function handle_studyatw_consultation_form() {
	// ...existing form-processing code (validation, saving, confirmation email)...

	studyatw_crm_send_lead( array(
		'name'     => sanitize_text_field( $_POST['name'] ?? '' ),
		'email'    => sanitize_email( $_POST['email'] ?? '' ),
		'phone'    => sanitize_text_field( $_POST['phone'] ?? '' ),
		'formName' => 'Free Consultation Form',
		'consent'  => isset( $_POST['consent_checkbox'] ),
	) );

	wp_redirect( home_url( '/thank-you' ) );
	exit;
}
*/

// Pattern 2 — form submits via AJAX to wp_ajax_{action} / wp_ajax_nopriv_{action}:
/*
add_action( 'wp_ajax_studyatw_contact_form', 'handle_studyatw_contact_form' );
add_action( 'wp_ajax_nopriv_studyatw_contact_form', 'handle_studyatw_contact_form' );
function handle_studyatw_contact_form() {
	// ...existing form-processing code...

	studyatw_crm_send_lead( array(
		'name'     => sanitize_text_field( $_POST['name'] ?? '' ),
		'email'    => sanitize_email( $_POST['email'] ?? '' ),
		'phone'    => sanitize_text_field( $_POST['phone'] ?? '' ),
		'formName' => 'Contact Form',
		'consent'  => isset( $_POST['consent_checkbox'] ),
	) );

	wp_send_json_success();
}
*/

// Pattern 3 — form is inline PHP in a page template, checking $_POST directly
// (no add_action at all, just plain procedural code in the template file):
/*
if ( $_SERVER['REQUEST_METHOD'] === 'POST' && isset( $_POST['studyatw_form_submit'] ) ) {
	// ...existing form-processing code...

	studyatw_crm_send_lead( array(
		'name'     => sanitize_text_field( $_POST['name'] ?? '' ),
		'email'    => sanitize_email( $_POST['email'] ?? '' ),
		'phone'    => sanitize_text_field( $_POST['phone'] ?? '' ),
		'formName' => 'Homepage Inquiry Form',
		'consent'  => isset( $_POST['consent_checkbox'] ),
	) );
}
*/

/**
 * ─────────────────────────────────────────────────────────────────────────
 * PATTERN 4 — the real /enquiry-from/ form specifically (2026-08-07).
 *
 * IMPORTANT: the $_POST key names below (first_name, last_name, etc.) are
 * inferred from the form's visible field LABELS, not confirmed against the
 * actual HTML `name=""` attributes on the live page — please check the real
 * form markup and correct any that don't match before using this. Wire this
 * into whichever of Pattern 1/2/3 above matches how this form's submission is
 * actually handled (swap the studyatw_crm_send_lead() call below into that
 * handler, don't add a second one).
 *
 * ALSO REQUIRED FIRST: this form currently has only an accuracy-confirmation
 * checkbox ("I confirm that all the details provided above are true..."),
 * which is NOT data-processing consent. A real, separate consent checkbox
 * needs to be added before this form can honestly send `consent: true` — see
 * the suggested snippet right below this block.
 * ─────────────────────────────────────────────────────────────────────────
 */
/*
studyatw_crm_send_lead( array(
	'name'                         => trim( sanitize_text_field( $_POST['first_name'] ?? '' ) . ' ' . sanitize_text_field( $_POST['last_name'] ?? '' ) ),
	'email'                        => sanitize_email( $_POST['email'] ?? '' ),
	'phone'                        => sanitize_text_field( $_POST['mobile_number'] ?? '' ),
	'formName'                     => 'Enquiry Form',
	'consent'                      => isset( $_POST['data_processing_consent'] ), // the NEW checkbox, not confirmation_checkbox
	'dob'                          => sanitize_text_field( $_POST['date_of_birth'] ?? '' ),
	'gender'                       => sanitize_text_field( $_POST['gender'] ?? '' ),
	'altPhone'                     => sanitize_text_field( $_POST['alternative_mobile'] ?? '' ),
	'preferredDegree'              => sanitize_text_field( $_POST['preferred_degree'] ?? '' ),
	'specialization'               => sanitize_text_field( $_POST['specialization'] ?? '' ),
	'targetCountry1'               => sanitize_text_field( $_POST['preferred_countries'] ?? '' ),
	'targetIntake'                 => sanitize_text_field( $_POST['intake_timing'] ?? '' ),
	'budgetRange'                  => sanitize_text_field( $_POST['budget'] ?? '' ),
	'tenthMarks'                   => sanitize_text_field( $_POST['cgpa_percentage_10th'] ?? '' ),
	'tenthBoard'                   => sanitize_text_field( $_POST['board_10th'] ?? '' ),
	'tenthPassingYear'             => sanitize_text_field( $_POST['passing_year_10th'] ?? '' ),
	'twelfthMarks'                 => sanitize_text_field( $_POST['cgpa_percentage_12th'] ?? '' ),
	'twelfthBoard'                 => sanitize_text_field( $_POST['board_12th'] ?? '' ),
	'twelfthPassingYear'           => sanitize_text_field( $_POST['passing_year_12th'] ?? '' ),
	'preferredCounsellingDateTime' => sanitize_text_field( $_POST['preferred_counselling_date_time'] ?? '' ),
	'notes'                        => sanitize_textarea_field( $_POST['questions_or_doubts'] ?? '' ),
) );
*/

/**
 * SUGGESTED consent checkbox to add to the /enquiry-from/ form — separate from
 * the existing "confirmation_checkbox" (which only confirms the details are
 * accurate, not that the person agrees to their data being processed).
 * Exact wording should be confirmed with StudyATW before adding — this mirrors
 * the wording already used on the /Contact2/ form, which already has real
 * consent language:
 *
 * <label>
 *   <input type="checkbox" name="data_processing_consent" required>
 *   By submitting this form, you agree to our Privacy Policy. We respect your
 *   privacy and will never share your data.
 * </label>
 */
