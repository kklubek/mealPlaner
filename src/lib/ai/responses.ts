import OpenAI from "openai";

export interface ResponsesClientLike {
  responses: {
    create: (
      params: OpenAI.Responses.ResponseCreateParamsNonStreaming,
    ) => Promise<OpenAI.Responses.Response>;
  };
}

export interface StructuredResponseWithRetryArgs {
  client: ResponsesClientLike;
  model: string;
  instructions: string;
  retryInstructions?: string;
  input: string;
  textFormat: OpenAI.Responses.ResponseFormatTextConfig;
  initialMaxOutputTokens: number;
  retryMaxOutputTokens: number;
  tools?: OpenAI.Responses.Tool[];
  allowToolFallback?: boolean;
  initialLowReasoningEffort?: boolean;
  temperature?: number;
  logContext: string;
  onToolsFallback?: () => void;
}

export interface StructuredResponseWithRetryResult {
  response: OpenAI.Responses.Response;
  retriedForLength: boolean;
  toolsFallbackUsed: boolean;
}

/**
 * Checks whether an OpenAI Responses API response was truncated due to max_output_tokens.
 */
export function isMaxOutputTokensIncomplete(
  response: Pick<OpenAI.Responses.Response, "status" | "incomplete_details">,
): boolean {
  return (
    response.status === "incomplete" &&
    response.incomplete_details?.reason === "max_output_tokens"
  );
}

/**
 * Safely extracts reasoning token count from an OpenAI Responses API usage object.
 */
export function getReasoningTokens(
  response: Pick<OpenAI.Responses.Response, "usage">,
): number {
  return response.usage?.output_tokens_details?.reasoning_tokens ?? 0;
}

const MAX_TOKENS_ERROR_HINTS = [
  "max_output_tokens",
  "max_tokens",
  "maximum",
  "too large",
  "at most",
  "exceeds",
] as const;

// Runtime cache of models that rejected the temperature parameter (never hardcoded).
const modelsWithoutTemperature = new Set<string>();

/**
 * Clears the runtime cache of models without temperature support (for tests).
 */
export function resetUnsupportedTemperatureModelsForTests(): void {
  modelsWithoutTemperature.clear();
}

async function createResponseWithFallback(args: {
  client: ResponsesClientLike;
  model: string;
  instructions: string;
  input: string;
  textFormat: OpenAI.Responses.ResponseFormatTextConfig;
  maxOutputTokens: number;
  tools?: OpenAI.Responses.Tool[];
  allowToolFallback: boolean;
  useLowReasoningEffort: boolean;
  temperature?: number;
  onToolsFallback?: () => void;
}): Promise<{
  response: OpenAI.Responses.Response;
  toolsFallbackUsed: boolean;
}> {
  let currentMaxTokens = args.maxOutputTokens;
  let currentLowReasoning = args.useLowReasoningEffort;
  let currentTemperature =
    args.temperature !== undefined && !modelsWithoutTemperature.has(args.model)
      ? args.temperature
      : undefined;
  let currentTools = args.tools && args.tools.length > 0 ? args.tools : undefined;
  let toolsFallbackUsed = false;

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const response = await args.client.responses.create({
        model: args.model,
        instructions: args.instructions,
        input: args.input,
        text: {
          format: args.textFormat,
        },
        max_output_tokens: currentMaxTokens,
        ...(currentTemperature !== undefined
          ? { temperature: currentTemperature }
          : {}),
        ...(currentTools ? { tools: currentTools } : {}),
        ...(currentLowReasoning ? { reasoning: { effort: "low" as const } } : {}),
      });

      return { response, toolsFallbackUsed };
    } catch (error) {
      if (error instanceof OpenAI.APIError) {
        const msg = error.message.toLowerCase();
        let adjusted = false;

        if (error.status === 400) {
          if (currentLowReasoning && msg.includes("reasoning")) {
            currentLowReasoning = false;
            adjusted = true;
          }

          if (currentTemperature !== undefined && msg.includes("temperature")) {
            modelsWithoutTemperature.add(args.model);
            currentTemperature = undefined;
            adjusted = true;
          }

          if (
            currentMaxTokens > 16000 &&
            MAX_TOKENS_ERROR_HINTS.some((hint) => msg.includes(hint))
          ) {
            currentMaxTokens = 16000;
            adjusted = true;
          }

          if (!adjusted && currentTools && args.allowToolFallback) {
            currentTools = undefined;
            toolsFallbackUsed = true;
            args.onToolsFallback?.();
            adjusted = true;
          }
        } else if (
          error.status === 404 &&
          currentTools &&
          args.allowToolFallback
        ) {
          currentTools = undefined;
          toolsFallbackUsed = true;
          args.onToolsFallback?.();
          adjusted = true;
        }

        if (adjusted && attempt < 4) {
          continue;
        }
      }

      throw error;
    }
  }

  throw new Error("Unreachable state in createResponseWithFallback.");
}

/**
 * Executes a structured OpenAI Responses API call with parameter compatibility fallbacks
 * and an automatic retry (higher token budget, compact instructions, and low reasoning effort)
 * if the response hits max_output_tokens.
 */
export async function createStructuredResponseWithRetry(
  args: StructuredResponseWithRetryArgs,
): Promise<StructuredResponseWithRetryResult> {
  const allowToolFallback = Boolean(args.allowToolFallback);
  const initialLowReasoningEffort = Boolean(args.initialLowReasoningEffort);

  const firstAttempt = await createResponseWithFallback({
    client: args.client,
    model: args.model,
    instructions: args.instructions,
    input: args.input,
    textFormat: args.textFormat,
    maxOutputTokens: args.initialMaxOutputTokens,
    tools: args.tools,
    allowToolFallback,
    useLowReasoningEffort: initialLowReasoningEffort,
    temperature: args.temperature,
    onToolsFallback: args.onToolsFallback,
  });

  let { response, toolsFallbackUsed } = firstAttempt;
  let retriedForLength = false;

  if (isMaxOutputTokensIncomplete(response)) {
    const reasoningTokens = getReasoningTokens(response);
    const outputTokens = response.usage?.output_tokens ?? 0;
    console.warn(
      `[AI] Przekroczono max_output_tokens (${args.initialMaxOutputTokens}, outputTokens=${outputTokens}, reasoningTokens=${reasoningTokens}) w ${args.logContext} — ponawiam (limit=${args.retryMaxOutputTokens}).`,
    );

    const retryResult = await createResponseWithFallback({
      client: args.client,
      model: args.model,
      instructions: args.retryInstructions ?? args.instructions,
      input: args.input,
      textFormat: args.textFormat,
      maxOutputTokens: args.retryMaxOutputTokens,
      tools: toolsFallbackUsed ? undefined : args.tools,
      allowToolFallback,
      useLowReasoningEffort: initialLowReasoningEffort || reasoningTokens > 0,
      temperature: args.temperature,
      onToolsFallback: args.onToolsFallback,
    });

    response = retryResult.response;
    toolsFallbackUsed = toolsFallbackUsed || retryResult.toolsFallbackUsed;
    retriedForLength = true;
  }

  return {
    response,
    retriedForLength,
    toolsFallbackUsed,
  };
}
