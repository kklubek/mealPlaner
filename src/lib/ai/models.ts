export const EXCLUDED_MODEL_PATTERNS = [
  "embedding",
  "whisper",
  "tts",
  "dall-e",
  "moderation",
  "audio",
  "realtime",
  "transcribe",
  "sora",
  "babbage",
  "davinci",
] as const;

export interface RawOpenAiModel {
  id: string;
  created: number;
  owned_by: string;
}

export interface OpenAiModelOption {
  id: string;
  created: number;
  ownedBy: string;
}

export function filterAndSortOpenAiModels(
  models: readonly RawOpenAiModel[],
): OpenAiModelOption[] {
  return models
    .filter((model) => {
      const lowerId = model.id.toLowerCase();
      return !EXCLUDED_MODEL_PATTERNS.some((pattern) => lowerId.includes(pattern));
    })
    .sort((a, b) => b.created - a.created)
    .map((model) => ({
      id: model.id,
      created: model.created,
      ownedBy: model.owned_by,
    }));
}
