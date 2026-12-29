import { m } from "#/paraglide/messages.js";

export function gameErrorMessage(code: unknown) {
  switch (code) {
    case "rematch_expired":
      return m.rematch_expired();
    case "guest_social":
      return m.guest_social();
    case "guest_quick_only":
      return m.guest_quick_only();
    case "internal_error":
      return m.error_internal_error();
    case "rate_limit_exceeded":
      return m.error_rate_limit_exceeded();
    case "auth_required":
      return m.error_auth_required();
    case "session_not_found":
      return m.error_session_not_found();
    case "session_user_mismatch":
      return m.error_session_user_mismatch();
    case "connect_first":
      return m.error_connect_first();
    case "missing_data":
      return m.error_missing_data();
    case "invalid_data":
      return m.error_invalid_data();
    case "unknown_message_type":
      return m.error_unknown_message_type();
    case "already_in_room":
      return m.error_already_in_room();
    case "room_not_found":
      return m.error_room_not_found();
    case "room_changed":
      return m.error_room_changed();
    case "room_full":
      return m.error_room_full();
    case "game_starting":
      return m.error_game_starting();
    case "game_already_started":
      return m.error_game_already_started();
    case "join_room_first":
      return m.error_join_room_first();
    case "host_only_start":
      return m.error_host_only_start();
    case "not_enough_players":
      return m.error_not_enough_players();
    case "players_disconnected":
      return m.error_players_disconnected();
    case "deal_choice_pending":
      return m.error_deal_choice_pending();
    case "no_deal_choice":
      return m.error_no_deal_choice();
    case "deal_chooser_only":
      return m.error_deal_chooser_only();
    case "cut_size_required":
      return m.error_cut_size_required();
    case "invalid_cut_size":
      return m.error_invalid_cut_size();
    case "invalid_game_mode":
      return m.error_invalid_game_mode();
    case "invalid_dealing_type":
      return m.error_invalid_dealing_type();
    case "invalid_dealing_order":
      return m.error_invalid_dealing_order();
    case "lobby_only_leave":
      return m.error_lobby_only_leave();
    case "player_inactive":
      return m.error_player_inactive();
    case "end_request_active":
      return m.error_end_request_active();
    case "end_request_cooldown":
      return m.error_end_request_cooldown();
    case "unknown_end_request":
      return m.error_unknown_end_request();
    case "end_request_not_found":
      return m.error_end_request_not_found();
    case "vote_ineligible":
      return m.error_vote_ineligible();
    case "unknown_emote":
      return m.error_unknown_emote();
    case "unknown_draw_source":
      return m.error_unknown_draw_source();
    case "not_your_turn":
      return m.error_not_your_turn();
    case "game_not_initialized":
      return m.error_game_not_initialized();
    case "game_not_in_progress":
      return m.error_game_not_in_progress();
    case "game_in_progress":
      return m.error_game_in_progress();
    case "cannot_start_next_round":
      return m.error_cannot_start_next_round();
    case "invalid_composition":
      return m.error_invalid_composition();
    case "already_drew":
      return m.error_already_drew();
    case "not_drawn":
      return m.error_not_drawn();
    case "cannot_take_discard":
      return m.error_cannot_take_discard();
    case "cards_not_in_hand":
      return m.error_cards_not_in_hand();
    case "initial_points":
      return m.error_initial_points();
    case "initial_own_composition":
      return m.error_initial_own_composition();
    case "keep_final_discard":
      return m.error_keep_final_discard();
    case "use_drawn_discard":
      return m.error_use_drawn_discard();
    case "player_not_found":
      return m.error_player_not_found();
    case "already_forfeited":
      return m.error_already_forfeited();
    case "invalid_card":
      return m.error_invalid_card();
    case "invalid_draft":
      return m.error_invalid_draft();
    case "name_required":
      return m.error_name_required();
    case "problem_required":
      return m.error_problem_required();
    case "problem_too_long":
      return m.error_problem_too_long();
    case "connection_failed":
      return m.error_connection_failed();
    case "connection_lost":
      return m.error_connection_lost();
    case "connection_unavailable":
      return m.error_connection_unavailable();
    case "invalid_server_message":
      return m.error_invalid_server_message();
    case "send_failed":
      return m.error_send_failed();
    case "command_timeout":
      return m.error_command_timeout();
    default:
      return m.error_unknown();
  }
}

export function isDraftError(code: string | undefined) {
  return (
    code === "invalid_composition" ||
    code === "cards_not_in_hand" ||
    code === "initial_points" ||
    code === "initial_own_composition" ||
    code === "keep_final_discard" ||
    code === "use_drawn_discard"
  );
}
