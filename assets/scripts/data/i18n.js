'use strict';
// This file contains a bunch of strings as global variables, so that we can use it to localise code that deals with DOM
// manipulation

// Global object to store our localisation data
var lc = {};

// deck.js
lc.import_deck_confirm_text = {{ partial "t.html" (dict "k" "import_deck_confirm_text" "loc" $.loc) | jsonify }};
lc.clear_deck_confirm_text = {{ partial "t.html" (dict "k" "clear_deck_confirm_text" "loc" $.loc) | jsonify }};
// account.js
lc.clear_account_confirm_text = {{ partial "t.html" (dict "k" "clear_account_confirm_text" "loc" $.loc) | jsonify }};
// Singular/plural pair; account.js picks a variant at runtime and substitutes the {streak} placeholder
// with the live count
lc.streak_days_count = {{ partial "t.html" (dict "k" "streak_days_count" "loc" $.loc) | jsonify }};
lc.streak_days_count_one = {{ partial "t.html" (dict "k" "streak_days_count_one" "loc" $.loc) | jsonify }};

lc.hours = {{ partial "t.html" (dict "k" "hours" "loc" $.loc) | jsonify }};
lc.milliseconds = {{ partial "t.html" (dict "k" "milliseconds" "loc" $.loc) | jsonify }};
lc.minutes = {{ partial "t.html" (dict "k" "minutes" "loc" $.loc) | jsonify }};
lc.seconds = {{ partial "t.html" (dict "k" "seconds" "loc" $.loc) | jsonify }};

lc.locale = {{ partial "t.html" (dict "k" "js_locale" "loc" $.loc) | jsonify }};

lc.no_sessions_recorded = {{ partial "t.html" (dict "k" "no_sessions_recorded" "loc" $.loc) | jsonify }};

lc.part_of = {{ partial "t.html" (dict "k" "part_of" "loc" $.loc) | jsonify }};
lc.deck_definitions = {{ partial "t.html" (dict "k" "character-info-widget-def-p" "loc" $.loc) | jsonify }};
lc.deck_card_edit = {{ partial "t.html" (dict "k" "deck_card_edit" "loc" $.loc) | jsonify }};


// deck-new.js
lc.unknown_character = {{ partial "t.html" (dict "k" "unknown_character" "loc" $.loc) | jsonify }};
lc.unknown_phrase = {{ partial "t.html" (dict "k" "unknown_phrase" "loc" $.loc) | jsonify }};

lc.character_variant_default = {{ partial "t.html" (dict "k" "character_variant_default" "loc" $.loc) | jsonify }};
lc.character_variant_kanji = {{ partial "t.html" (dict "k" "character_variant_kanji" "loc" $.loc) | jsonify }};
lc.character_variant_hanja = {{ partial "t.html" (dict "k" "character_variant_hanja" "loc" $.loc) | jsonify }};

lc.name_text_field_aria = {{ partial "t.html" (dict "k" "name_text_field_aria" "loc" $.loc) | jsonify }};
lc.character_text_field_aria = {{ partial "t.html" (dict "k" "character_text_field_aria" "loc" $.loc) | jsonify }};
lc.meaning_text_field_aria = {{ partial "t.html" (dict "k" "meaning_text_field_aria" "loc" $.loc) | jsonify }};
lc.character_variant_box_aria = {{ partial "t.html" (dict "k" "character_variant_box_aria" "loc" $.loc) | jsonify }};

lc.card_name = {{ partial "t.html" (dict "k" "card_name" "loc" $.loc) | jsonify }};
lc.card_phrase = {{ partial "t.html" (dict "k" "card_phrase" "loc" $.loc) | jsonify }};
lc.card_character = {{ partial "t.html" (dict "k" "card_character" "loc" $.loc) | jsonify }};

// main-page.js
lc.finish_page_header = {{ partial "t.html" (dict "k" "finish_page_header" "loc" $.loc) | jsonify }};
lc.finish_page_characters_reviewed = {{ partial "t.html" (dict "k" "finish_page_characters_reviewed" "loc" $.loc) | jsonify }};
lc.finish_page_phrases_reviewed = {{ partial "t.html" (dict "k" "finish_page_phrases_reviewed" "loc" $.loc) | jsonify }};
lc.finish_page_accuracy = {{ partial "t.html" (dict "k" "finish_page_accuracy" "loc" $.loc) | jsonify }};
lc.finish_page_session_len = {{ partial "t.html" (dict "k" "finish_page_session_len" "loc" $.loc) | jsonify }};
// Singular/plural pair; main-page.js picks a variant at runtime. The {streak} placeholder survives the
// build (no value is passed for it) and is substituted with the live count
lc.finish_page_streak_increased = {{ partial "t.html" (dict "k" "finish_page_streak_increased" "loc" $.loc) | jsonify }};
lc.finish_page_streak_increased_one = {{ partial "t.html" (dict "k" "finish_page_streak_increased_one" "loc" $.loc) | jsonify }};
lc.finish_page_continue = {{ partial "t.html" (dict "k" "finish_page_continue" "loc" $.loc) | jsonify }};

lc.phrases_count_phrase = {{ partial "t.html" (dict "k" "deck-phrases-header" "loc" $.loc) | jsonify }};
lc.phrases_count_errors = {{ partial "t.html" (dict "k" "phrases_count_errors" "loc" $.loc) | jsonify }};
lc.phrases_count_cards = {{ partial "t.html" (dict "k" "phrases_count_cards" "loc" $.loc) | jsonify }};
lc.phrases_count_spelling = {{ partial "t.html" (dict "k" "phrases_count_spelling" "loc" $.loc) | jsonify }};

lc.to_be_loaded = {{ partial "t.html" (dict "k" "to_be_loaded" "loc" $.loc) | jsonify }};

lc.start_button_text = {{ partial "t.html" (dict "k" "start-button" "loc" $.loc) | jsonify }};

// FIXME: This should be handled in the template
lc.no_cards_link_deck = {{ partial "t.html" (dict "k" "no_cards_link_deck" "loc" $.loc) | jsonify }};
lc.no_cards_text = {{ partial "t.html" (dict "k" "no_cards_text" "loc" $.loc) | jsonify }};
lc.no_cards_text_postfix = {{ partial "t.html" (dict "k" "no_cards_text_postfix" "loc" $.loc) | jsonify }};

lc.deck_new_delete_card = {{ partial "t.html" (dict "k" "deck-new-delete-card" "loc" $.loc) | jsonify }};
lc.deck_new_delete_phrase = {{ partial "t.html" (dict "k" "deck-new-delete-phrase" "loc" $.loc) | jsonify }};
// Why the editor refused to save. {character} is filled in at runtime
lc.deck_edit_error_empty_character = {{ partial "t.html" (dict "k" "deck_edit_error_empty_character" "loc" $.loc) | jsonify }};
lc.deck_edit_error_single_character = {{ partial "t.html" (dict "k" "deck_edit_error_single_character" "loc" $.loc) | jsonify }};
lc.deck_edit_error_empty_phrase = {{ partial "t.html" (dict "k" "deck_edit_error_empty_phrase" "loc" $.loc) | jsonify }};
lc.deck_edit_error_no_stroke_data = {{ partial "t.html" (dict "k" "deck_edit_error_no_stroke_data" "loc" $.loc) | jsonify }};
lc.deck_edit_error_duplicate = {{ partial "t.html" (dict "k" "deck_edit_error_duplicate" "loc" $.loc) | jsonify }};

// marketplace.js
lc.pre_leveled_up = {{ partial "t.html" (dict "k" "pre_leveled_up" "loc" $.loc) | jsonify }};

lc.deck_import = {{ partial "t.html" (dict "k" "import-deck-button" "loc" $.loc) | jsonify }};
lc.deck_source = {{ partial "t.html" (dict "k" "deck_source" "loc" $.loc) | jsonify }};
lc.deck_download = {{ partial "t.html" (dict "k" "deck_download" "loc" $.loc) | jsonify }};

// The {} placeholder is filled at runtime by createErrorElement (status code)
lc.marketplace_load_error = {{ partial "t.html" (dict "k" "marketplace_load_error" "loc" $.loc) | jsonify }};
// deck.js and marketplace.js, when a deck file fails validation
lc.import_deck_invalid = {{ partial "t.html" (dict "k" "import_deck_invalid" "loc" $.loc) | jsonify }};

lc.community_decks_header = {{ partial "t.html" (dict "k" "community_decks_header" "loc" $.loc) | jsonify }};

// theme switcher (theme-selector.js) and the practice page (main-page.js)
lc.theme_button = {{ partial "t.html" (dict "k" "theme_button" "loc" $.loc) | jsonify }};
lc.session_exit = {{ partial "t.html" (dict "k" "session_exit" "loc" $.loc) | jsonify }};
lc.session_queue_note = {{ partial "t.html" (dict "k" "session_queue_note" "loc" $.loc) | jsonify }};
lc.session_errors_count = {{ partial "t.html" (dict "k" "session_errors_count" "loc" $.loc) | jsonify }};
lc.session_errors_count_one = {{ partial "t.html" (dict "k" "session_errors_count_one" "loc" $.loc) | jsonify }};
// The strip's label swaps between this and the two stage names (phrases_count_cards /
// phrases_count_phrase) as the round moves from cards to phrases
lc.session_round_in_progress = {{ partial "t.html" (dict "k" "session_round_in_progress" "loc" $.loc) | jsonify }};
lc.deck_knowledge_label = {{ partial "t.html" (dict "k" "deck_knowledge_label" "loc" $.loc) | jsonify }};
lc.deck_summary = {{ partial "t.html" (dict "k" "deck_summary" "loc" $.loc) | jsonify }};
lc.count_cards = {{ partial "t.html" (dict "k" "count_cards" "loc" $.loc) | jsonify }};
lc.count_cards_one = {{ partial "t.html" (dict "k" "count_cards_one" "loc" $.loc) | jsonify }};
lc.count_phrases = {{ partial "t.html" (dict "k" "count_phrases" "loc" $.loc) | jsonify }};
lc.count_phrases_one = {{ partial "t.html" (dict "k" "count_phrases_one" "loc" $.loc) | jsonify }};
lc.today_of_goal = {{ partial "t.html" (dict "k" "today_of_goal" "loc" $.loc) | jsonify }};
lc.today_of_goal_one = {{ partial "t.html" (dict "k" "today_of_goal_one" "loc" $.loc) | jsonify }};
lc.today_no_goal = {{ partial "t.html" (dict "k" "today_no_goal" "loc" $.loc) | jsonify }};
lc.today_goal_met = {{ partial "t.html" (dict "k" "today_goal_met" "loc" $.loc) | jsonify }};
lc.today_goal_left = {{ partial "t.html" (dict "k" "today_goal_left" "loc" $.loc) | jsonify }};
lc.today_goal_left_one = {{ partial "t.html" (dict "k" "today_goal_left_one" "loc" $.loc) | jsonify }};
lc.streak_freeze_held = {{ partial "t.html" (dict "k" "streak_freeze_held" "loc" $.loc) | jsonify }};
lc.streak_freeze_held_one = {{ partial "t.html" (dict "k" "streak_freeze_held_one" "loc" $.loc) | jsonify }};

// app-bar streak/gems panel (daily-streak.js). The first five are the same labels the account page's
// profile card and shop render from HTML; the panel needs them from JS as well
lc.streak_field = {{ partial "t.html" (dict "k" "streak-field" "loc" $.loc) | jsonify }};
lc.gems_label = {{ partial "t.html" (dict "k" "gems_label" "loc" $.loc) | jsonify }};
lc.gems_panel_hint = {{ partial "t.html" (dict "k" "gems_panel_hint" "loc" $.loc) | jsonify }};
lc.streak_freeze_field = {{ partial "t.html" (dict "k" "streak-freeze-field" "loc" $.loc) | jsonify }};
lc.streak_freeze_cost_field = {{ partial "t.html" (dict "k" "streak-freeze-cost-field" "loc" $.loc) | jsonify }};
lc.buy_streak_freeze_button = {{ partial "t.html" (dict "k" "buy_streak_freeze_button" "loc" $.loc) | jsonify }};
lc.streak_panel_none = {{ partial "t.html" (dict "k" "streak_panel_none" "loc" $.loc) | jsonify }};
lc.streak_panel_safe = {{ partial "t.html" (dict "k" "streak_panel_safe" "loc" $.loc) | jsonify }};
lc.streak_panel_protected = {{ partial "t.html" (dict "k" "streak_panel_protected" "loc" $.loc) | jsonify }};
lc.streak_panel_at_risk = {{ partial "t.html" (dict "k" "streak_panel_at_risk" "loc" $.loc) | jsonify }};
lc.theme_search_placeholder = {{ partial "t.html" (dict "k" "theme_search_placeholder" "loc" $.loc) | jsonify }};

// app-bar hearts panel (hearts.js) and the practice page's out-of-hearts idle screen (main-page.js)
lc.hearts_label = {{ partial "t.html" (dict "k" "hearts-field" "loc" $.loc) | jsonify }};
lc.hearts_panel_hint = {{ partial "t.html" (dict "k" "hearts_panel_hint" "loc" $.loc) | jsonify }};
lc.heart_cost_field = {{ partial "t.html" (dict "k" "heart_cost_field" "loc" $.loc) | jsonify }};
lc.buy_heart_button = {{ partial "t.html" (dict "k" "buy_heart_button" "loc" $.loc) | jsonify }};
lc.hearts_full = {{ partial "t.html" (dict "k" "hearts_full" "loc" $.loc) | jsonify }};
lc.heart_too_expensive = {{ partial "t.html" (dict "k" "heart_too_expensive" "loc" $.loc) | jsonify }};
lc.out_of_hearts_note = {{ partial "t.html" (dict "k" "out_of_hearts_note" "loc" $.loc) | jsonify }};

// the out-of-hearts popup that pauses a round (showOutOfHeartsModal in main-page.js)
lc.out_of_hearts_title = {{ partial "t.html" (dict "k" "out_of_hearts_title" "loc" $.loc) | jsonify }};
lc.out_of_hearts_body = {{ partial "t.html" (dict "k" "out_of_hearts_body" "loc" $.loc) | jsonify }};
lc.out_of_hearts_continue = {{ partial "t.html" (dict "k" "out_of_hearts_continue" "loc" $.loc) | jsonify }};
lc.out_of_hearts_continue_blocked = {{ partial "t.html" (dict "k" "out_of_hearts_continue_blocked" "loc" $.loc) | jsonify }};
lc.out_of_hearts_cannot_buy = {{ partial "t.html" (dict "k" "out_of_hearts_cannot_buy" "loc" $.loc) | jsonify }};
lc.session_end_round = {{ partial "t.html" (dict "k" "session_end_round" "loc" $.loc) | jsonify }};

// browser-support gate (browser-support.js). Read by key through window.lc[key] rather than as
// lc.<key>, so a search for their uses won't find them. The nojs_* keys are HTML-only (noscript) and
// are not needed here.
lc.unsupported_title = {{ partial "t.html" (dict "k" "unsupported_title" "loc" $.loc) | jsonify }};
lc.unsupported_privacy_body = {{ partial "t.html" (dict "k" "unsupported_privacy_body" "loc" $.loc) | jsonify }};
lc.unsupported_outdated_body = {{ partial "t.html" (dict "k" "unsupported_outdated_body" "loc" $.loc) | jsonify }};
lc.unsupported_reload = {{ partial "t.html" (dict "k" "unsupported_reload" "loc" $.loc) | jsonify }};

// character database loading UI (char-loading-ui.js)
lc.char_loading_title = {{ partial "t.html" (dict "k" "char_loading_title" "loc" $.loc) | jsonify }};
lc.char_loading_subtitle = {{ partial "t.html" (dict "k" "char_loading_subtitle" "loc" $.loc) | jsonify }};
lc.char_updating_label = {{ partial "t.html" (dict "k" "char_updating_label" "loc" $.loc) | jsonify }};

// deck import loading UI (marketplace.js)
lc.deck_import_title = {{ partial "t.html" (dict "k" "deck_import_title" "loc" $.loc) | jsonify }};
lc.deck_import_subtitle = {{ partial "t.html" (dict "k" "deck_import_subtitle" "loc" $.loc) | jsonify }};

// onboarding tutorial (tutorial.js and scripts/components/tutorial/)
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

// activity calendar (activity-calendar.js). The {count}/{date} placeholders survive the build and
// are filled in at runtime
lc.activity_legend_less = {{ partial "t.html" (dict "k" "activity_legend_less" "loc" $.loc) | jsonify }};
lc.activity_legend_more = {{ partial "t.html" (dict "k" "activity_legend_more" "loc" $.loc) | jsonify }};
lc.activity_tooltip = {{ partial "t.html" (dict "k" "activity_tooltip" "loc" $.loc) | jsonify }};
lc.activity_tooltip_one = {{ partial "t.html" (dict "k" "activity_tooltip_one" "loc" $.loc) | jsonify }};
lc.activity_tooltip_none = {{ partial "t.html" (dict "k" "activity_tooltip_none" "loc" $.loc) | jsonify }};

// gems, streak freezes and the daily streak goal (account.js, streak-goal.js, main-page.js). The
// {goal}/{gems} placeholders survive the build and are filled in at runtime
lc.streak_goal_aria_label = {{ partial "t.html" (dict "k" "streak-goal-aria-label" "loc" $.loc) | jsonify }};
// Singular/plural pair, like streak_days_count above
lc.streak_goal_sessions = {{ partial "t.html" (dict "k" "streak_goal_sessions" "loc" $.loc) | jsonify }};
lc.streak_goal_sessions_one = {{ partial "t.html" (dict "k" "streak_goal_sessions_one" "loc" $.loc) | jsonify }};
lc.streak_goal_modal_title = {{ partial "t.html" (dict "k" "streak_goal_modal_title" "loc" $.loc) | jsonify }};
lc.streak_goal_modal_body = {{ partial "t.html" (dict "k" "streak_goal_modal_body" "loc" $.loc) | jsonify }};
lc.streak_goal_modal_confirm = {{ partial "t.html" (dict "k" "streak_goal_modal_confirm" "loc" $.loc) | jsonify }};
lc.streak_freeze_needs_goal = {{ partial "t.html" (dict "k" "streak_freeze_needs_goal" "loc" $.loc) | jsonify }};
lc.streak_freeze_full = {{ partial "t.html" (dict "k" "streak_freeze_full" "loc" $.loc) | jsonify }};
lc.streak_freeze_too_expensive = {{ partial "t.html" (dict "k" "streak_freeze_too_expensive" "loc" $.loc) | jsonify }};
lc.gems_amount = {{ partial "t.html" (dict "k" "gems_amount" "loc" $.loc) | jsonify }};
lc.gems_gain = {{ partial "t.html" (dict "k" "gems_gain" "loc" $.loc) | jsonify }};

// privacy-policy consent gate (privacy-consent.js). The modal is built in JS on every page, so its
// strings have to come through here rather than out of a template
lc.privacy_consent_title = {{ partial "t.html" (dict "k" "privacy_consent_title" "loc" $.loc) | jsonify }};
lc.privacy_consent_body = {{ partial "t.html" (dict "k" "privacy_consent_body" "loc" $.loc) | jsonify }};
lc.privacy_consent_link = {{ partial "t.html" (dict "k" "privacy_consent_link" "loc" $.loc) | jsonify }};
lc.privacy_consent_accept = {{ partial "t.html" (dict "k" "privacy_consent_accept" "loc" $.loc) | jsonify }};
lc.save_failed = {{ partial "t.html" (dict "k" "save_failed" "loc" $.loc) | jsonify }};
lc.deck_edit_error_duplicate_phrase = {{ partial "t.html" (dict "k" "deck_edit_error_duplicate_phrase" "loc" $.loc) | jsonify }};
lc.deck_import_failed = {{ partial "t.html" (dict "k" "deck_import_failed" "loc" $.loc) | jsonify }};
lc.char_loading_failed = {{ partial "t.html" (dict "k" "char_loading_failed" "loc" $.loc) | jsonify }};
lc.language_label = {{ partial "t.html" (dict "k" "language_label" "loc" $.loc) | jsonify }};
lc.tutorial_def_good = {{ partial "t.html" (dict "k" "tutorial_def_good" "loc" $.loc) | jsonify }};
lc.tutorial_def_fine = {{ partial "t.html" (dict "k" "tutorial_def_fine" "loc" $.loc) | jsonify }};
lc.tutorial_def_ok = {{ partial "t.html" (dict "k" "tutorial_def_ok" "loc" $.loc) | jsonify }};
lc.tutorial_def_hello = {{ partial "t.html" (dict "k" "tutorial_def_hello" "loc" $.loc) | jsonify }};
lc.tutorial_def_you = {{ partial "t.html" (dict "k" "tutorial_def_you" "loc" $.loc) | jsonify }};

// Accounts and Plus
lc.guest = {{ partial "t.html" (dict "k" "guest" "loc" $.loc) | jsonify }};
lc.guest_initial = {{ partial "t.html" (dict "k" "guest_initial" "loc" $.loc) | jsonify }};
lc.account_log_in = {{ partial "t.html" (dict "k" "account_log_in" "loc" $.loc) | jsonify }};
lc.account_banner_dismiss = {{ partial "t.html" (dict "k" "account_banner_dismiss" "loc" $.loc) | jsonify }};
lc.account_billing_updated = {{ partial "t.html" (dict "k" "account_billing_updated" "loc" $.loc) | jsonify }};
lc.account_checkout_success = {{ partial "t.html" (dict "k" "account_checkout_success" "loc" $.loc) | jsonify }};
lc.account_checkout_cancelled = {{ partial "t.html" (dict "k" "account_checkout_cancelled" "loc" $.loc) | jsonify }};
lc.account_checkout_unavailable = {{ partial "t.html" (dict "k" "account_checkout_unavailable" "loc" $.loc) | jsonify }};
lc.account_error_generic = {{ partial "t.html" (dict "k" "account_error_generic" "loc" $.loc) | jsonify }};
lc.account_error_network = {{ partial "t.html" (dict "k" "account_error_network" "loc" $.loc) | jsonify }};
lc.account_error_rate_limited = {{ partial "t.html" (dict "k" "account_error_rate_limited" "loc" $.loc) | jsonify }};
lc.account_error_upstream = {{ partial "t.html" (dict "k" "account_error_upstream" "loc" $.loc) | jsonify }};
lc.account_error_deck_full = {{ partial "t.html" (dict "k" "account_error_deck_full" "loc" $.loc) | jsonify }};
lc.account_import_title = {{ partial "t.html" (dict "k" "account_import_title" "loc" $.loc) | jsonify }};
lc.account_import_body = {{ partial "t.html" (dict "k" "account_import_body" "loc" $.loc) | jsonify }};
lc.account_import_note = {{ partial "t.html" (dict "k" "account_import_note" "loc" $.loc) | jsonify }};
lc.account_import_accept = {{ partial "t.html" (dict "k" "account_import_accept" "loc" $.loc) | jsonify }};
lc.account_import_skip = {{ partial "t.html" (dict "k" "account_import_skip" "loc" $.loc) | jsonify }};
lc.account_import_button = {{ partial "t.html" (dict "k" "account_import_button" "loc" $.loc) | jsonify }};
lc.account_import_done = {{ partial "t.html" (dict "k" "account_import_done" "loc" $.loc) | jsonify }};
lc.account_loading_title = {{ partial "t.html" (dict "k" "account_loading_title" "loc" $.loc) | jsonify }};
lc.account_loading_body = {{ partial "t.html" (dict "k" "account_loading_body" "loc" $.loc) | jsonify }};
lc.account_not_enough_gems = {{ partial "t.html" (dict "k" "account_not_enough_gems" "loc" $.loc) | jsonify }};
lc.account_restricted_banned = {{ partial "t.html" (dict "k" "account_restricted_banned" "loc" $.loc) | jsonify }};
lc.account_restricted_suspended = {{ partial "t.html" (dict "k" "account_restricted_suspended" "loc" $.loc) | jsonify }};
lc.account_restricted_reason = {{ partial "t.html" (dict "k" "account_restricted_reason" "loc" $.loc) | jsonify }};
lc.account_session_ended = {{ partial "t.html" (dict "k" "account_session_ended" "loc" $.loc) | jsonify }};
lc.account_signed_in = {{ partial "t.html" (dict "k" "account_signed_in" "loc" $.loc) | jsonify }};
lc.account_signin_failed = {{ partial "t.html" (dict "k" "account_signin_failed" "loc" $.loc) | jsonify }};
lc.account_signin_expired = {{ partial "t.html" (dict "k" "account_signin_expired" "loc" $.loc) | jsonify }};
lc.account_signin_cancelled = {{ partial "t.html" (dict "k" "account_signin_cancelled" "loc" $.loc) | jsonify }};
lc.account_unreachable = {{ partial "t.html" (dict "k" "account_unreachable" "loc" $.loc) | jsonify }};
lc.anki_import_running = {{ partial "t.html" (dict "k" "anki_import_running" "loc" $.loc) | jsonify }};
lc.anki_import_done = {{ partial "t.html" (dict "k" "anki_import_done" "loc" $.loc) | jsonify }};
lc.anki_import_invalid = {{ partial "t.html" (dict "k" "anki_import_invalid" "loc" $.loc) | jsonify }};
lc.anki_import_too_large = {{ partial "t.html" (dict "k" "anki_import_too_large" "loc" $.loc) | jsonify }};
lc.anki_needs_sync = {{ partial "t.html" (dict "k" "anki_needs_sync" "loc" $.loc) | jsonify }};
lc.dialog_cancel = {{ partial "t.html" (dict "k" "dialog_cancel" "loc" $.loc) | jsonify }};
lc.out_of_hearts_plus = {{ partial "t.html" (dict "k" "out_of_hearts_plus" "loc" $.loc) | jsonify }};
lc.out_of_hearts_plus_lapsed = {{ partial "t.html" (dict "k" "out_of_hearts_plus_lapsed" "loc" $.loc) | jsonify }};
lc.plus_badge = {{ partial "t.html" (dict "k" "plus_badge" "loc" $.loc) | jsonify }};
lc.plus_get = {{ partial "t.html" (dict "k" "plus_get" "loc" $.loc) | jsonify }};
lc.plus_already_subscribed = {{ partial "t.html" (dict "k" "plus_already_subscribed" "loc" $.loc) | jsonify }};
lc.plus_banner_grace = {{ partial "t.html" (dict "k" "plus_banner_grace" "loc" $.loc) | jsonify }};
lc.plus_banner_lapsed = {{ partial "t.html" (dict "k" "plus_banner_lapsed" "loc" $.loc) | jsonify }};
lc.plus_buy_monthly = {{ partial "t.html" (dict "k" "plus_buy_monthly" "loc" $.loc) | jsonify }};
lc.plus_buy_yearly = {{ partial "t.html" (dict "k" "plus_buy_yearly" "loc" $.loc) | jsonify }};
lc.plus_cancel = {{ partial "t.html" (dict "k" "plus_cancel" "loc" $.loc) | jsonify }};
lc.plus_cancel_confirm_title = {{ partial "t.html" (dict "k" "plus_cancel_confirm_title" "loc" $.loc) | jsonify }};
lc.plus_cancel_confirm_body = {{ partial "t.html" (dict "k" "plus_cancel_confirm_body" "loc" $.loc) | jsonify }};
lc.plus_cancel_confirm_button = {{ partial "t.html" (dict "k" "plus_cancel_confirm_button" "loc" $.loc) | jsonify }};
lc.plus_cancel_done = {{ partial "t.html" (dict "k" "plus_cancel_done" "loc" $.loc) | jsonify }};
lc.plus_error_already_canceling = {{ partial "t.html" (dict "k" "plus_error_already_canceling" "loc" $.loc) | jsonify }};
lc.plus_error_not_canceling = {{ partial "t.html" (dict "k" "plus_error_not_canceling" "loc" $.loc) | jsonify }};
lc.plus_error_subscription_ended = {{ partial "t.html" (dict "k" "plus_error_subscription_ended" "loc" $.loc) | jsonify }};
lc.plus_error_no_subscription = {{ partial "t.html" (dict "k" "plus_error_no_subscription" "loc" $.loc) | jsonify }};
lc.plus_device_last_seen = {{ partial "t.html" (dict "k" "plus_device_last_seen" "loc" $.loc) | jsonify }};
lc.plus_device_remove = {{ partial "t.html" (dict "k" "plus_device_remove" "loc" $.loc) | jsonify }};
lc.plus_device_remove_title = {{ partial "t.html" (dict "k" "plus_device_remove_title" "loc" $.loc) | jsonify }};
lc.plus_device_remove_body = {{ partial "t.html" (dict "k" "plus_device_remove_body" "loc" $.loc) | jsonify }};
lc.plus_device_rename = {{ partial "t.html" (dict "k" "plus_device_rename" "loc" $.loc) | jsonify }};
lc.plus_device_renamed = {{ partial "t.html" (dict "k" "plus_device_renamed" "loc" $.loc) | jsonify }};
lc.plus_device_this = {{ partial "t.html" (dict "k" "plus_device_this" "loc" $.loc) | jsonify }};
lc.plus_devices_example = {{ partial "t.html" (dict "k" "plus_devices_example" "loc" $.loc) | jsonify }};
lc.plus_invoice_paid = {{ partial "t.html" (dict "k" "plus_invoice_paid" "loc" $.loc) | jsonify }};
lc.plus_invoice_open = {{ partial "t.html" (dict "k" "plus_invoice_open" "loc" $.loc) | jsonify }};
lc.plus_invoice_void = {{ partial "t.html" (dict "k" "plus_invoice_void" "loc" $.loc) | jsonify }};
lc.plus_invoice_uncollectible = {{ partial "t.html" (dict "k" "plus_invoice_uncollectible" "loc" $.loc) | jsonify }};
lc.plus_invoice_draft = {{ partial "t.html" (dict "k" "plus_invoice_draft" "loc" $.loc) | jsonify }};
lc.plus_invoice_view = {{ partial "t.html" (dict "k" "plus_invoice_view" "loc" $.loc) | jsonify }};
lc.plus_locked_free = {{ partial "t.html" (dict "k" "plus_locked_free" "loc" $.loc) | jsonify }};
lc.plus_locked_lapsed = {{ partial "t.html" (dict "k" "plus_locked_lapsed" "loc" $.loc) | jsonify }};
lc.plus_locked_signed_out = {{ partial "t.html" (dict "k" "plus_locked_signed_out" "loc" $.loc) | jsonify }};
lc.plus_manage_billing = {{ partial "t.html" (dict "k" "plus_manage_billing" "loc" $.loc) | jsonify }};
lc.plus_plan_due = {{ partial "t.html" (dict "k" "plus_plan_due" "loc" $.loc) | jsonify }};
lc.plus_plan_due_one = {{ partial "t.html" (dict "k" "plus_plan_due_one" "loc" $.loc) | jsonify }};
lc.plus_plan_due_now = {{ partial "t.html" (dict "k" "plus_plan_due_now" "loc" $.loc) | jsonify }};
lc.plus_plan_due_on = {{ partial "t.html" (dict "k" "plus_plan_due_on" "loc" $.loc) | jsonify }};
lc.plus_plan_empty = {{ partial "t.html" (dict "k" "plus_plan_empty" "loc" $.loc) | jsonify }};
lc.plus_push_description = {{ partial "t.html" (dict "k" "plus_push_description" "loc" $.loc) | jsonify }};
lc.plus_push_blocked = {{ partial "t.html" (dict "k" "plus_push_blocked" "loc" $.loc) | jsonify }};
lc.plus_push_failed = {{ partial "t.html" (dict "k" "plus_push_failed" "loc" $.loc) | jsonify }};
lc.plus_push_unsupported = {{ partial "t.html" (dict "k" "plus_push_unsupported" "loc" $.loc) | jsonify }};
lc.plus_resubscribe = {{ partial "t.html" (dict "k" "plus_resubscribe" "loc" $.loc) | jsonify }};
lc.plus_resume = {{ partial "t.html" (dict "k" "plus_resume" "loc" $.loc) | jsonify }};
lc.plus_resume_done = {{ partial "t.html" (dict "k" "plus_resume_done" "loc" $.loc) | jsonify }};
lc.plus_stats_accuracy = {{ partial "t.html" (dict "k" "plus_stats_accuracy" "loc" $.loc) | jsonify }};
lc.plus_stats_active_days = {{ partial "t.html" (dict "k" "plus_stats_active_days" "loc" $.loc) | jsonify }};
lc.plus_stats_error_rate = {{ partial "t.html" (dict "k" "plus_stats_error_rate" "loc" $.loc) | jsonify }};
lc.plus_stats_level = {{ partial "t.html" (dict "k" "plus_stats_level" "loc" $.loc) | jsonify }};
lc.plus_stats_mastered = {{ partial "t.html" (dict "k" "plus_stats_mastered" "loc" $.loc) | jsonify }};
lc.plus_stats_no_weak = {{ partial "t.html" (dict "k" "plus_stats_no_weak" "loc" $.loc) | jsonify }};
lc.plus_stats_rounds_30 = {{ partial "t.html" (dict "k" "plus_stats_rounds_30" "loc" $.loc) | jsonify }};
lc.plus_stats_rounds_total = {{ partial "t.html" (dict "k" "plus_stats_rounds_total" "loc" $.loc) | jsonify }};
lc.plus_stats_time_30 = {{ partial "t.html" (dict "k" "plus_stats_time_30" "loc" $.loc) | jsonify }};
lc.plus_stats_never_reviewed = {{ partial "t.html" (dict "k" "plus_stats_never_reviewed" "loc" $.loc) | jsonify }};
lc.plus_stats_restricted = {{ partial "t.html" (dict "k" "plus_stats_restricted" "loc" $.loc) | jsonify }};
lc.plus_status_active = {{ partial "t.html" (dict "k" "plus_status_active" "loc" $.loc) | jsonify }};
lc.plus_status_canceling = {{ partial "t.html" (dict "k" "plus_status_canceling" "loc" $.loc) | jsonify }};
lc.plus_status_free = {{ partial "t.html" (dict "k" "plus_status_free" "loc" $.loc) | jsonify }};
lc.plus_status_grace = {{ partial "t.html" (dict "k" "plus_status_grace" "loc" $.loc) | jsonify }};
lc.plus_status_lapsed = {{ partial "t.html" (dict "k" "plus_status_lapsed" "loc" $.loc) | jsonify }};
lc.plus_status_one = {{ partial "t.html" (dict "k" "plus_status_one" "loc" $.loc) | jsonify }};
lc.plus_status_one_replacing = {{ partial "t.html" (dict "k" "plus_status_one_replacing" "loc" $.loc) | jsonify }};
lc.plus_status_signed_out = {{ partial "t.html" (dict "k" "plus_status_signed_out" "loc" $.loc) | jsonify }};
lc.plus_sync_description = {{ partial "t.html" (dict "k" "plus_sync_description" "loc" $.loc) | jsonify }};
lc.plus_sync_local_note = {{ partial "t.html" (dict "k" "plus_sync_local_note" "loc" $.loc) | jsonify }};
lc.plus_sync_off_title = {{ partial "t.html" (dict "k" "plus_sync_off_title" "loc" $.loc) | jsonify }};
lc.plus_sync_off_body = {{ partial "t.html" (dict "k" "plus_sync_off_body" "loc" $.loc) | jsonify }};
lc.plus_sync_off_button = {{ partial "t.html" (dict "k" "plus_sync_off_button" "loc" $.loc) | jsonify }};
lc.plus_unlimited_lives_on = {{ partial "t.html" (dict "k" "plus_unlimited_lives_on" "loc" $.loc) | jsonify }};
lc.plus_update_payment = {{ partial "t.html" (dict "k" "plus_update_payment" "loc" $.loc) | jsonify }};
lc.round_finish_pending = {{ partial "t.html" (dict "k" "round_finish_pending" "loc" $.loc) | jsonify }};
lc.round_needs_connection = {{ partial "t.html" (dict "k" "round_needs_connection" "loc" $.loc) | jsonify }};
lc.round_nothing_playable = {{ partial "t.html" (dict "k" "round_nothing_playable" "loc" $.loc) | jsonify }};
lc.round_rejected = {{ partial "t.html" (dict "k" "round_rejected" "loc" $.loc) | jsonify }};
lc.clear_account_confirm_signed_in = {{ partial "t.html" (dict "k" "clear_account_confirm_signed_in" "loc" $.loc) | jsonify }};
// settings-plus.js: the account activity log (GET /v1/me/activity)
lc.activity_empty = {{ partial "t.html" (dict "k" "activity_empty" "loc" $.loc) | jsonify }};
lc.activity_more = {{ partial "t.html" (dict "k" "activity_more" "loc" $.loc) | jsonify }};
lc.activity_failed = {{ partial "t.html" (dict "k" "activity_failed" "loc" $.loc) | jsonify }};
lc.activity_by_system = {{ partial "t.html" (dict "k" "activity_by_system" "loc" $.loc) | jsonify }};
lc.activity_by_stripe = {{ partial "t.html" (dict "k" "activity_by_stripe" "loc" $.loc) | jsonify }};
lc.activity_by_heapforge = {{ partial "t.html" (dict "k" "activity_by_heapforge" "loc" $.loc) | jsonify }};
lc.activity_other = {{ partial "t.html" (dict "k" "activity_other" "loc" $.loc) | jsonify }};
lc.activity_sync_count = {{ partial "t.html" (dict "k" "activity_sync_count" "loc" $.loc) | jsonify }};
// One activity_<action> key per audit action the API shows users ("." in the action becomes "_").
// billing_subscription_not_refunded isn't one: it words billing.subscription_refunded with no refund
{{- range slice "auth_login" "auth_logout" "auth_refresh_token_reused" "auth_upstream_session_ended" "auth_other_devices_signed_out" "account_settings_changed" "account_notification_prefs_changed" "device_renamed" "device_removed" "device_push_subscribed" "device_push_unsubscribed" "sync_local_profile_imported" "sync_changes_applied" "sync_anki_imported" "game_streak_goal_set" "game_hearts_bought" "game_streak_freezes_bought" "game_cheat_flagged" "billing_checkout_started" "billing_portal_opened" "billing_cancel_requested" "billing_resumed" "billing_subscription_changed" "billing_invoice_changed" "billing_subscription_superseded" "billing_subscription_refunded" "billing_subscription_not_refunded" "heapforge_account_closed" "heapforge_entitlements_changed" "heapforge_data_exported" "admin_user_banned" "admin_user_unbanned" "admin_user_suspended" "admin_user_unsuspended" "audit_purged" }}
lc.activity_{{ . }} = {{ partial "t.html" (dict "k" (printf "activity_%s" .) "loc" $.loc) | jsonify }};
{{- end }}
