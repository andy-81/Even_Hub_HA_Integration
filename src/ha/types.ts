export interface HAEntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown> & {
    friendly_name?: string;
    unit_of_measurement?: string;
    device_class?: string;
    icon?: string;
  };
  last_changed: string;
  last_updated: string;
}

export interface StateChangedEvent {
  event_type: 'state_changed';
  data: {
    entity_id: string;
    old_state: HAEntityState | null;
    new_state: HAEntityState | null;
  };
}

export interface PersistentNotificationsUpdatedEvent {
  event_type: 'persistent_notifications_updated';
  data: unknown;
}

export interface PersistentNotification {
  notification_id: string;
  title?: string;
  message: string;
  status?: string;
  created_at?: string;
}

export interface HAEvent {
  event_type: string;
  data: unknown;
  origin?: string;
  time_fired?: string;
}

export interface HAConfigInfo {
  version: string;
  location_name: string;
  time_zone: string;
}

export interface HistoryPoint {
  state: string;
  last_changed: string;
}

export type AssistEventType =
  | 'run-start'
  | 'run-end'
  | 'stt-start'
  | 'stt-end'
  | 'intent-start'
  | 'intent-end'
  | 'tts-start'
  | 'tts-end'
  | 'error';

export interface AssistEvent {
  type: AssistEventType;
  data?: {
    stt_output?: { text: string };
    intent_output?: {
      response?: { speech?: { plain?: { speech?: string } } };
    };
    tts_output?: { url?: string; media_id?: string };
    code?: string;
    message?: string;
  };
}
