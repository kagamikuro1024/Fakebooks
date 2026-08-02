import json
import os
from typing import Any, Callable, Optional, Type

from pydantic import BaseModel, ValidationError


active_fake_scenario: Optional[dict[str, Any]] = None
last_execution_trace: dict[str, Any] = {}


def _response_json(raw: str) -> str:
    cleaned = raw.rsplit("</thought>", 1)[-1].strip()
    start = cleaned.find("{")
    if start < 0:
        return cleaned
    _, end = json.JSONDecoder().raw_decode(cleaned[start:])
    return cleaned[start:start + end]


class LLMClient:
    def __init__(self, provider: str = "openai", model: str = "gpt-5-nano") -> None:
        self.provider = "fake" if os.getenv("AI_PROVIDER") == "fake" else provider
        self.model = os.getenv("OPENAI_MODEL", model)
        self.api_key = os.getenv("OPENAI_API_KEY")
        self.base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
        self.timeout_seconds = float(os.getenv("OPENAI_TIMEOUT_SECONDS", "20"))
        self.temperature = float(os.getenv("OPENAI_TEMPERATURE", "0.3"))

    def generate_chat_response(
        self,
        system_prompt: str,
        messages: list[dict[str, str]],
        response_schema: Type[BaseModel],
        tools: list[dict[str, Any]] | None = None,
        tool_executor: Callable[[str, dict[str, Any]], dict[str, Any]] | None = None,
    ) -> BaseModel:
        global last_execution_trace
        if self.provider == "fake":
            raw = active_fake_scenario.get("mock_llm_response", {}) if active_fake_scenario else {}
            last_execution_trace = {"prompt": system_prompt, "messages": messages, "raw_output": raw}
            return response_schema.model_validate(raw)

        if not self.api_key:
            raise ValueError("OPENAI_API_KEY is not set.")

        from openai import OpenAI

        client = OpenAI(api_key=self.api_key, base_url=self.base_url, timeout=self.timeout_seconds)
        formatted = [{"role": "system", "content": system_prompt}, *messages]
        kwargs: dict[str, Any] = {
            "model": self.model,
            "messages": formatted,
            "response_format": {"type": "json_object"},
        }
        if not self.model.lower().startswith(("gpt-5", "o1", "o3", "o4")):
            kwargs["temperature"] = self.temperature

        if tools:
            kwargs["tools"] = tools

        message = client.chat.completions.create(**kwargs).choices[0].message
        tool_results = []
        if message.tool_calls and tool_executor:
            formatted.append(message.model_dump(exclude_none=True))
            for call in message.tool_calls:
                try:
                    input = json.loads(call.function.arguments)
                except ValueError:
                    input = {}
                result = tool_executor(call.function.name, input)
                tool_results.append({"name": call.function.name, "input": input, "output": result})
                formatted.append({
                    "role": "tool",
                    "tool_call_id": call.id,
                    "content": json.dumps(result, ensure_ascii=False),
                })
            final_kwargs = {**kwargs, "messages": formatted}
            final_kwargs.pop("tools", None)
            message = client.chat.completions.create(**final_kwargs).choices[0].message

        raw = message.content or ""
        last_execution_trace = {
            "prompt": system_prompt,
            "messages": messages,
            "tools": tools or [],
            "tool_results": tool_results,
            "raw_output": raw,
        }
        try:
            return response_schema.model_validate_json(_response_json(raw))
        except (ValidationError, ValueError) as exc:
            raise ValueError(f"LLM returned invalid ChatResponseData: {exc}") from exc