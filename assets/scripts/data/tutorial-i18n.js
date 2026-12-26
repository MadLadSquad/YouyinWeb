'use strict';
// Localised strings used exclusively by the onboarding tutorial (tutorial.js and
// scripts/components/tutorial/*.js). Kept out of the core bundle's i18n.js and bundled into the
// lazily-loaded tutorial.<locale>.js bundle instead, so returning users (tutorialDone === "true")
// never download or parse these 85 strings.

lc.tutorial_next = {{ partial "t.html" (dict "k" "tutorial_next" "loc" $.loc) | jsonify }};
lc.tutorial_done = {{ partial "t.html" (dict "k" "tutorial_done" "loc" $.loc) | jsonify }};
lc.tutorial_skip = {{ partial "t.html" (dict "k" "tutorial_skip" "loc" $.loc) | jsonify }};
lc.tutorial_continue = {{ partial "t.html" (dict "k" "tutorial_continue" "loc" $.loc) | jsonify }};
lc.tutorial_finish = {{ partial "t.html" (dict "k" "tutorial_finish" "loc" $.loc) | jsonify }};

lc.tutorial_intro_title = {{ partial "t.html" (dict "k" "tutorial_intro_title" "loc" $.loc) | jsonify }};
lc.tutorial_intro_body = {{ partial "t.html" (dict "k" "tutorial_intro_body" "loc" $.loc) | jsonify }};
lc.tutorial_outro_title = {{ partial "t.html" (dict "k" "tutorial_outro_title" "loc" $.loc) | jsonify }};
lc.tutorial_outro_body = {{ partial "t.html" (dict "k" "tutorial_outro_body" "loc" $.loc) | jsonify }};

lc.tutorial_marketplace_title = {{ partial "t.html" (dict "k" "tutorial_marketplace_title" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_intro = {{ partial "t.html" (dict "k" "tutorial_marketplace_intro" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_search_title = {{ partial "t.html" (dict "k" "tutorial_marketplace_search_title" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_search = {{ partial "t.html" (dict "k" "tutorial_marketplace_search" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_import_title = {{ partial "t.html" (dict "k" "tutorial_marketplace_import_title" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_import = {{ partial "t.html" (dict "k" "tutorial_marketplace_import" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_import_replay = {{ partial "t.html" (dict "k" "tutorial_marketplace_import_replay" "loc" $.loc) | jsonify }};
lc.tutorial_marketplace_unavailable = {{ partial "t.html" (dict "k" "tutorial_marketplace_unavailable" "loc" $.loc) | jsonify }};

lc.tutorial_deck_title = {{ partial "t.html" (dict "k" "tutorial_deck_title" "loc" $.loc) | jsonify }};
lc.tutorial_deck_intro = {{ partial "t.html" (dict "k" "tutorial_deck_intro" "loc" $.loc) | jsonify }};
lc.tutorial_deck_newcard_title = {{ partial "t.html" (dict "k" "tutorial_deck_newcard_title" "loc" $.loc) | jsonify }};
lc.tutorial_deck_newcard = {{ partial "t.html" (dict "k" "tutorial_deck_newcard" "loc" $.loc) | jsonify }};

lc.tutorial_review_edit_title = {{ partial "t.html" (dict "k" "tutorial_review_edit_title" "loc" $.loc) | jsonify }};
lc.tutorial_review_edit = {{ partial "t.html" (dict "k" "tutorial_review_edit" "loc" $.loc) | jsonify }};
lc.tutorial_review_partof_title = {{ partial "t.html" (dict "k" "tutorial_review_partof_title" "loc" $.loc) | jsonify }};
lc.tutorial_review_partof = {{ partial "t.html" (dict "k" "tutorial_review_partof" "loc" $.loc) | jsonify }};

lc.tutorial_card_ime_title = {{ partial "t.html" (dict "k" "tutorial_card_ime_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_ime = {{ partial "t.html" (dict "k" "tutorial_card_ime" "loc" $.loc) | jsonify }};
lc.tutorial_card_input_title = {{ partial "t.html" (dict "k" "tutorial_card_input_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_input = {{ partial "t.html" (dict "k" "tutorial_card_input" "loc" $.loc) | jsonify }};
lc.tutorial_card_preview_title = {{ partial "t.html" (dict "k" "tutorial_card_preview_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_preview = {{ partial "t.html" (dict "k" "tutorial_card_preview" "loc" $.loc) | jsonify }};
lc.tutorial_card_save_title = {{ partial "t.html" (dict "k" "tutorial_card_save_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_save = {{ partial "t.html" (dict "k" "tutorial_card_save" "loc" $.loc) | jsonify }};

lc.tutorial_phrase_input_title = {{ partial "t.html" (dict "k" "tutorial_phrase_input_title" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_input = {{ partial "t.html" (dict "k" "tutorial_phrase_input" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_save_title = {{ partial "t.html" (dict "k" "tutorial_phrase_save_title" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_save = {{ partial "t.html" (dict "k" "tutorial_phrase_save" "loc" $.loc) | jsonify }};

lc.tutorial_session_title = {{ partial "t.html" (dict "k" "tutorial_session_title" "loc" $.loc) | jsonify }};
lc.tutorial_session_start = {{ partial "t.html" (dict "k" "tutorial_session_start" "loc" $.loc) | jsonify }};
lc.tutorial_session_replay = {{ partial "t.html" (dict "k" "tutorial_session_replay" "loc" $.loc) | jsonify }};
lc.tutorial_session_done_title = {{ partial "t.html" (dict "k" "tutorial_session_done_title" "loc" $.loc) | jsonify }};
lc.tutorial_session_done = {{ partial "t.html" (dict "k" "tutorial_session_done" "loc" $.loc) | jsonify }};

lc.tutorial_account_stats_title = {{ partial "t.html" (dict "k" "tutorial_account_stats_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_stats = {{ partial "t.html" (dict "k" "tutorial_account_stats" "loc" $.loc) | jsonify }};

lc.tutorial_card_pron_title = {{ partial "t.html" (dict "k" "tutorial_card_pron_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_pron = {{ partial "t.html" (dict "k" "tutorial_card_pron" "loc" $.loc) | jsonify }};
lc.tutorial_card_defs_title = {{ partial "t.html" (dict "k" "tutorial_card_defs_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_defs = {{ partial "t.html" (dict "k" "tutorial_card_defs" "loc" $.loc) | jsonify }};
lc.tutorial_cardreview_title = {{ partial "t.html" (dict "k" "tutorial_cardreview_title" "loc" $.loc) | jsonify }};
lc.tutorial_cardreview = {{ partial "t.html" (dict "k" "tutorial_cardreview" "loc" $.loc) | jsonify }};
lc.tutorial_cardreview_phrase_title = {{ partial "t.html" (dict "k" "tutorial_cardreview_phrase_title" "loc" $.loc) | jsonify }};
lc.tutorial_cardreview_phrase = {{ partial "t.html" (dict "k" "tutorial_cardreview_phrase" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_pron_title = {{ partial "t.html" (dict "k" "tutorial_phrase_pron_title" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_pron = {{ partial "t.html" (dict "k" "tutorial_phrase_pron" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_defs_title = {{ partial "t.html" (dict "k" "tutorial_phrase_defs_title" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_defs = {{ partial "t.html" (dict "k" "tutorial_phrase_defs" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_subcard_title = {{ partial "t.html" (dict "k" "tutorial_phrase_subcard_title" "loc" $.loc) | jsonify }};
lc.tutorial_phrase_subcard = {{ partial "t.html" (dict "k" "tutorial_phrase_subcard" "loc" $.loc) | jsonify }};
lc.tutorial_review_phrase_title = {{ partial "t.html" (dict "k" "tutorial_review_phrase_title" "loc" $.loc) | jsonify }};
lc.tutorial_review_phrase = {{ partial "t.html" (dict "k" "tutorial_review_phrase" "loc" $.loc) | jsonify }};
lc.tutorial_review_navigate_title = {{ partial "t.html" (dict "k" "tutorial_review_navigate_title" "loc" $.loc) | jsonify }};
lc.tutorial_review_navigate = {{ partial "t.html" (dict "k" "tutorial_review_navigate" "loc" $.loc) | jsonify }};

lc.tutorial_card_variant_title = {{ partial "t.html" (dict "k" "tutorial_card_variant_title" "loc" $.loc) | jsonify }};
lc.tutorial_card_variant = {{ partial "t.html" (dict "k" "tutorial_card_variant" "loc" $.loc) | jsonify }};
lc.tutorial_account_extensive_title = {{ partial "t.html" (dict "k" "tutorial_account_extensive_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_extensive = {{ partial "t.html" (dict "k" "tutorial_account_extensive" "loc" $.loc) | jsonify }};
lc.tutorial_account_levelreduce_title = {{ partial "t.html" (dict "k" "tutorial_account_levelreduce_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_levelreduce = {{ partial "t.html" (dict "k" "tutorial_account_levelreduce" "loc" $.loc) | jsonify }};
lc.tutorial_account_goal_title = {{ partial "t.html" (dict "k" "tutorial_account_goal_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_goal = {{ partial "t.html" (dict "k" "tutorial_account_goal" "loc" $.loc) | jsonify }};
lc.tutorial_account_language_title = {{ partial "t.html" (dict "k" "tutorial_account_language_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_language = {{ partial "t.html" (dict "k" "tutorial_account_language" "loc" $.loc) | jsonify }};
lc.tutorial_account_theme_title = {{ partial "t.html" (dict "k" "tutorial_account_theme_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_theme = {{ partial "t.html" (dict "k" "tutorial_account_theme" "loc" $.loc) | jsonify }};
lc.tutorial_account_replay_title = {{ partial "t.html" (dict "k" "tutorial_account_replay_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_replay = {{ partial "t.html" (dict "k" "tutorial_account_replay" "loc" $.loc) | jsonify }};
lc.tutorial_account_clear_title = {{ partial "t.html" (dict "k" "tutorial_account_clear_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_clear = {{ partial "t.html" (dict "k" "tutorial_account_clear" "loc" $.loc) | jsonify }};
lc.tutorial_account_activity_title = {{ partial "t.html" (dict "k" "tutorial_account_activity_title" "loc" $.loc) | jsonify }};
lc.tutorial_account_activity = {{ partial "t.html" (dict "k" "tutorial_account_activity" "loc" $.loc) | jsonify }};

lc.tutorial_def_good = {{ partial "t.html" (dict "k" "tutorial_def_good" "loc" $.loc) | jsonify }};
lc.tutorial_def_fine = {{ partial "t.html" (dict "k" "tutorial_def_fine" "loc" $.loc) | jsonify }};
lc.tutorial_def_ok = {{ partial "t.html" (dict "k" "tutorial_def_ok" "loc" $.loc) | jsonify }};
lc.tutorial_def_hello = {{ partial "t.html" (dict "k" "tutorial_def_hello" "loc" $.loc) | jsonify }};
lc.tutorial_def_you = {{ partial "t.html" (dict "k" "tutorial_def_you" "loc" $.loc) | jsonify }};
