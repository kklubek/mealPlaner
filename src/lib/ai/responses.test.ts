import assert from "node:assert/strict";
import test from "node:test";
import OpenAI from "openai";
import {
  createStructuredResponseWithRetry,
  getReasoningTokens,
  isMaxOutputTokensIncomplete,
  resetUnsupportedTemperatureModelsForTests,
  type ResponsesClientLike,
} from "./responses.ts";

function makeResponse(
  overrides: Partial<OpenAI.Responses.Response> = {},
): OpenAI.Responses.Response {
  return {
    id: "resp_test",
    created_at: 1700000000,
    error: null,
    incomplete_details: null,
    instructions: null,
    metadata: null,
    model: "gpt-test",
    object: "response",
    output: [],
    output_text: '{"ok":true}',
    parallel_tool_calls: false,
    temperature: null,
    tool_choice: "auto",
    tools: [],
    top_p: null,
    status: "completed",
    usage: {
      input_tokens: 100,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: 200,
      output_tokens_details: { reasoning_tokens: 0 },
      total_tokens: 300,
    },
    ...overrides,
  };
}

const dummyFormat: OpenAI.Responses.ResponseFormatTextConfig = {
  type: "json_object",
};

test("zwraca wynik bez ponowienia, gdy pierwsza odpowiedź ma status completed", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-4.1",
    instructions: "STD",
    retryInstructions: "COMPACT",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 10000,
    retryMaxOutputTokens: 24000,
    logContext: "test",
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.instructions, "STD");
  assert.equal(calls[0]?.max_output_tokens, 10000);
  assert.equal(result.retriedForLength, false);
  assert.equal(result.toolsFallbackUsed, false);
  assert.equal(isMaxOutputTokensIncomplete(result.response), false);
});

test("przy max_output_tokens i reasoning_tokens=0 ponawia z retryInstructions i bez reasoning", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        if (calls.length === 1) {
          return makeResponse({
            status: "incomplete",
            incomplete_details: { reason: "max_output_tokens" },
            usage: {
              input_tokens: 100,
              input_tokens_details: { cached_tokens: 0 },
              output_tokens: 10000,
              output_tokens_details: { reasoning_tokens: 0 },
              total_tokens: 10100,
            },
          });
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-4.1",
    instructions: "STD",
    retryInstructions: "COMPACT",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 10000,
    retryMaxOutputTokens: 24000,
    logContext: "test",
  });

  assert.equal(calls.length, 2);
  assert.equal(calls[1]?.instructions, "COMPACT");
  assert.equal(calls[1]?.max_output_tokens, 24000);
  assert.equal(calls[1]?.reasoning, undefined);
  assert.equal(result.retriedForLength, true);
});

test("przy max_output_tokens i reasoning_tokens>0 ponawia z reasoning.effort=low", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        if (calls.length === 1) {
          return makeResponse({
            status: "incomplete",
            incomplete_details: { reason: "max_output_tokens" },
            usage: {
              input_tokens: 100,
              input_tokens_details: { cached_tokens: 0 },
              output_tokens: 10000,
              output_tokens_details: { reasoning_tokens: 7200 },
              total_tokens: 10100,
            },
          });
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-5",
    instructions: "STD",
    retryInstructions: "COMPACT",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 10000,
    retryMaxOutputTokens: 24000,
    logContext: "test",
  });

  assert.equal(calls.length, 2);
  assert.equal(getReasoningTokens(makeResponse({
    usage: {
      input_tokens: 1,
      input_tokens_details: { cached_tokens: 0 },
      output_tokens: 2,
      output_tokens_details: { reasoning_tokens: 7200 },
      total_tokens: 3,
    },
  })), 7200);
  assert.deepEqual(calls[1]?.reasoning, { effort: "low" });
  assert.equal(result.retriedForLength, true);
});

test("przy APIError 400 o nieobsługiwanym reasoning zdejmuje reasoning i ponawia", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        if (calls.length === 1) {
          throw new OpenAI.APIError(
            400,
            { message: "Unsupported parameter: reasoning" },
            "Unsupported parameter: reasoning",
            {},
          );
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-4o",
    instructions: "STD",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 6000,
    retryMaxOutputTokens: 12000,
    initialLowReasoningEffort: true,
    logContext: "test",
  });

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0]?.reasoning, { effort: "low" });
  assert.equal(calls[1]?.reasoning, undefined);
  assert.equal(result.response.status, "completed");
});

test("przy APIError 400 dla max_output_tokens > 16000 ogranicza limit do 16000 i ponawia", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        if (calls.length === 1) {
          return makeResponse({
            status: "incomplete",
            incomplete_details: { reason: "max_output_tokens" },
          });
        }
        if (calls.length === 2) {
          throw new OpenAI.APIError(
            400,
            { message: "max_output_tokens exceeds maximum allowed (16384)" },
            "max_output_tokens exceeds maximum allowed (16384)",
            {},
          );
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-4o-mini",
    instructions: "STD",
    retryInstructions: "COMPACT",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 12000,
    retryMaxOutputTokens: 24000,
    logContext: "test",
  });

  assert.equal(calls.length, 3);
  assert.equal(calls[1]?.max_output_tokens, 24000);
  assert.equal(calls[2]?.max_output_tokens, 16000);
  assert.equal(result.retriedForLength, true);
});

test("przy allowToolFallback=true i błędzie 400/404 wyłącza tools i nie przywraca ich przy ponowieniu", async () => {
  const calls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  let fallbackCallbackCount = 0;

  const client: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        calls.push(params);
        if (calls.length === 1) {
          throw new OpenAI.APIError(
            400,
            { message: "Tool web_search_preview is not supported by this model" },
            "Tool web_search_preview is not supported by this model",
            {},
          );
        }
        if (calls.length === 2) {
          return makeResponse({
            status: "incomplete",
            incomplete_details: { reason: "max_output_tokens" },
            usage: {
              input_tokens: 100,
              input_tokens_details: { cached_tokens: 0 },
              output_tokens: 12000,
              output_tokens_details: { reasoning_tokens: 4000 },
              total_tokens: 12100,
            },
          });
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  const result = await createStructuredResponseWithRetry({
    client,
    model: "gpt-4.1-mini",
    instructions: "STD",
    retryInstructions: "COMPACT",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 12000,
    retryMaxOutputTokens: 24000,
    tools: [
      {
        type: "web_search_preview",
        user_location: { type: "approximate", country: "PL" },
      },
    ],
    allowToolFallback: true,
    logContext: "/api/ai/ideas",
    onToolsFallback: () => {
      fallbackCallbackCount += 1;
    },
  });

  assert.equal(calls.length, 3);
  assert.equal(Boolean(calls[0]?.tools), true);
  assert.equal(calls[1]?.tools, undefined);
  assert.equal(calls[2]?.tools, undefined);
  assert.deepEqual(calls[2]?.reasoning, { effort: "low" });
  assert.equal(fallbackCallbackCount, 1);
  assert.equal(result.toolsFallbackUsed, true);
  assert.equal(result.retriedForLength, true);
});

test("propaguje błędy 401/500 oraz 400 przy allowToolFallback=false", async () => {
  const unauthorizedClient: ResponsesClientLike = {
    responses: {
      create: async () => {
        throw new OpenAI.APIError(
          401,
          { message: "Invalid API key" },
          "Invalid API key",
          {},
        );
      },
    },
  };

  await assert.rejects(
    () =>
      createStructuredResponseWithRetry({
        client: unauthorizedClient,
        model: "gpt-4.1",
        instructions: "STD",
        input: "{}",
        textFormat: dummyFormat,
        initialMaxOutputTokens: 6000,
        retryMaxOutputTokens: 12000,
        logContext: "test",
      }),
    (err) => err instanceof OpenAI.APIError && err.status === 401,
  );

  const noToolFallbackClient: ResponsesClientLike = {
    responses: {
      create: async () => {
        throw new OpenAI.APIError(
          400,
          { message: "Unsupported tool" },
          "Unsupported tool",
          {},
        );
      },
    },
  };

  await assert.rejects(
    () =>
      createStructuredResponseWithRetry({
        client: noToolFallbackClient,
        model: "gpt-4.1",
        instructions: "STD",
        input: "{}",
        textFormat: dummyFormat,
        initialMaxOutputTokens: 6000,
        retryMaxOutputTokens: 12000,
        tools: [{ type: "web_search_preview" }],
        allowToolFallback: false,
        logContext: "test",
      }),
    (err) => err instanceof OpenAI.APIError && err.status === 400,
  );
});

test("przekazuje temperature gdy podane oraz zapamiętuje modele bez obsługi temperature po błędzie 400", async () => {
  resetUnsupportedTemperatureModelsForTests();

  const supportedCalls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const supportedClient: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        supportedCalls.push(params);
        return makeResponse({ status: "completed" });
      },
    },
  };

  await createStructuredResponseWithRetry({
    client: supportedClient,
    model: "model-with-temp",
    instructions: "STD",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 6000,
    retryMaxOutputTokens: 12000,
    temperature: 1.05,
    logContext: "test",
  });

  assert.equal(supportedCalls.length, 1);
  assert.equal(supportedCalls[0]?.temperature, 1.05);

  const fallbackCalls: OpenAI.Responses.ResponseCreateParamsNonStreaming[] = [];
  const noTempClient: ResponsesClientLike = {
    responses: {
      create: async (params) => {
        fallbackCalls.push(params);
        if (params.temperature !== undefined) {
          throw new OpenAI.APIError(
            400,
            { message: "Unsupported parameter: 'temperature' is not supported with this model." },
            "Unsupported parameter: 'temperature' is not supported with this model.",
            {},
          );
        }
        return makeResponse({ status: "completed" });
      },
    },
  };

  await createStructuredResponseWithRetry({
    client: noTempClient,
    model: "model-no-temp",
    instructions: "STD",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 6000,
    retryMaxOutputTokens: 12000,
    temperature: 1.05,
    logContext: "test",
  });

  assert.equal(fallbackCalls.length, 2);
  assert.equal(fallbackCalls[0]?.temperature, 1.05);
  assert.equal(fallbackCalls[1]?.temperature, undefined);

  // Second call for the same model should skip temperature immediately
  await createStructuredResponseWithRetry({
    client: noTempClient,
    model: "model-no-temp",
    instructions: "STD",
    input: "{}",
    textFormat: dummyFormat,
    initialMaxOutputTokens: 6000,
    retryMaxOutputTokens: 12000,
    temperature: 1.05,
    logContext: "test",
  });

  assert.equal(fallbackCalls.length, 3);
  assert.equal(fallbackCalls[2]?.temperature, undefined);
  resetUnsupportedTemperatureModelsForTests();
});
