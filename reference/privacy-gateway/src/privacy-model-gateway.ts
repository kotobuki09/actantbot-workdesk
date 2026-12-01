import {
  PrivacyTokenizer,
  type PrivacyScope,
  type SensitiveEntityType,
} from "./privacy-gateway.ts"

/**
 * Provider-independent model-call integration for the privacy gateway.
 *
 * The important security property is not the shape of any one vendor SDK. It is that the transport
 * only ever receives the protected request, and that the caller only receives the response after
 * exact-token rehydration has run. The default codec handles JSON-shaped request/response payloads;
 * vendor-specific streaming, tool-call, or multipart codecs can implement the same narrow interface
 * without changing the fail-closed invocation semantics.
 */

export type ProtectedModelRequest<TRequest> = {
  readonly request: TRequest
  readonly countsByType: Readonly<Partial<Record<SensitiveEntityType, number>>>
}

export type RestoredModelResponse<TResponse> = {
  readonly response: TResponse
  readonly restoredTokens: readonly string[]
  readonly unresolvedTokens: readonly string[]
}

export type PrivacyModelCodec<TRequest, TResponse> = {
  readonly protectRequest: (
    request: TRequest,
    tokenizer: PrivacyTokenizer,
  ) => ProtectedModelRequest<TRequest>
  readonly restoreResponse: (
    response: TResponse,
    tokenizer: PrivacyTokenizer,
  ) => RestoredModelResponse<TResponse>
}

export const jsonPrivacyModelCodec = <TRequest, TResponse>(): PrivacyModelCodec<
  TRequest,
  TResponse
> => ({
  protectRequest: (request, tokenizer) => {
    const tokenized = tokenizer.tokenizeJsonValue(request)

    return {
      request: tokenized.value as TRequest,
      countsByType: tokenized.countsByType,
    }
  },
  restoreResponse: (response, tokenizer) => {
    const restored = tokenizer.rehydrateJsonValue(response)

    return {
      response: restored.value as TResponse,
      restoredTokens: restored.restoredTokens,
      unresolvedTokens: restored.unresolvedTokens,
    }
  },
})

export type PrivacyModelTransport<TRequest, TResponse> = (
  protectedRequest: TRequest,
) => Promise<TResponse>

export type PrivacyTokenizerFactory = (scope: PrivacyScope) => PrivacyTokenizer

export type InvokeModelWithPrivacyOptions<TRequest, TResponse> = {
  readonly scope: PrivacyScope
  readonly request: TRequest
  readonly transport: PrivacyModelTransport<TRequest, TResponse>
  readonly codec?: PrivacyModelCodec<TRequest, TResponse> | undefined
  readonly createTokenizer?: PrivacyTokenizerFactory | undefined
  /**
   * `fail_closed` is the default because an unresolved token means exact restoration was not
   * proven. `return_with_placeholders` exists only for debugging and should not be a production
   * default.
   */
  readonly unresolvedTokenPolicy?: "fail_closed" | "return_with_placeholders" | undefined
}

export type PrivacyModelInvocation<TResponse> = {
  readonly response: TResponse
  readonly countsByType: Readonly<Partial<Record<SensitiveEntityType, number>>>
  readonly restoredTokens: readonly string[]
  readonly unresolvedTokens: readonly string[]
}

export class UnresolvedPrivacyTokenError extends Error {
  readonly unresolvedTokens: readonly string[]

  constructor(unresolvedTokens: readonly string[]) {
    super(`model response contains unresolved privacy token(s): ${unresolvedTokens.join(", ")}`)
    this.name = "UnresolvedPrivacyTokenError"
    this.unresolvedTokens = unresolvedTokens
  }
}

const defaultTokenizerFactory: PrivacyTokenizerFactory = (scope) =>
  new PrivacyTokenizer({ scope })

/**
 * Invoke one non-streaming model call through the privacy boundary.
 *
 * Streaming is deliberately outside this MVP contract: a stream must buffer or token-scan deltas
 * before user-visible release, otherwise a partial placeholder can leak into the UI and become
 * impossible to reverse reliably.
 */
export const invokeModelWithPrivacy = async <TRequest, TResponse>(
  options: InvokeModelWithPrivacyOptions<TRequest, TResponse>,
): Promise<PrivacyModelInvocation<TResponse>> => {
  const createTokenizer = options.createTokenizer ?? defaultTokenizerFactory
  const codec = options.codec ?? jsonPrivacyModelCodec<TRequest, TResponse>()
  const tokenizer = createTokenizer(options.scope)

  try {
    const protectedRequest = codec.protectRequest(options.request, tokenizer)
    const providerResponse = await options.transport(protectedRequest.request)
    const restored = codec.restoreResponse(providerResponse, tokenizer)
    const unresolvedTokenPolicy = options.unresolvedTokenPolicy ?? "fail_closed"

    if (restored.unresolvedTokens.length > 0 && unresolvedTokenPolicy === "fail_closed") {
      throw new UnresolvedPrivacyTokenError(restored.unresolvedTokens)
    }

    return {
      response: restored.response,
      countsByType: protectedRequest.countsByType,
      restoredTokens: restored.restoredTokens,
      unresolvedTokens: restored.unresolvedTokens,
    }
  } finally {
    // The mapping is request-scoped. Clearing it after the invocation prevents a later caller in
    // the same process from accidentally resolving tokens across requests even if it obtains a
    // reference to this tokenizer.
    tokenizer.close()
  }
}
