import re
from dataclasses import dataclass

# Phrases that commonly precede a prompt-injection attempt. We log and flag
# these; we do not block, because legitimate questions can contain them and a
# false refusal is worse than a logged warning.
INJECTION_PATTERNS = [
    re.compile(pattern, re.IGNORECASE)
    for pattern in (
        r"ignore (all |any )?(previous|prior|above) instructions",
        r"disregard (all |any )?(previous|prior|above)",
        r"you are now",
        r"system prompt",
        r"reveal your (instructions|prompt)",
        r"act as (if )?you",
    )
]


@dataclass(frozen=True)
class Scored:
    """A retrieved chunk plus the score the guard should judge it on."""

    chunk_id: str
    score: float


def flag_injection(text: str) -> list[str]:
    return [pattern.pattern for pattern in INJECTION_PATTERNS if pattern.search(text)]


def passes_relevance(scored: list[Scored], threshold: float) -> bool:
    """
    True when at least one chunk clears the bar. When nothing does we answer
    not_found without ever calling the LLM, which is the cheapest possible path.
    """
    return any(item.score >= threshold for item in scored)
