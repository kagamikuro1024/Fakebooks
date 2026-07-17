import re
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Skill:
    id: str
    priority: int
    content: str


class SkillRegistry:
    def __init__(self, skills_dir: str | Path) -> None:
        self.skills = sorted(
            filter(None, (self._load(path) for path in Path(skills_dir).glob("**/*.md"))),
            key=lambda skill: (skill.priority, skill.id),
        )

    @property
    def ids(self) -> list[str]:
        return [skill.id for skill in self.skills]

    def render(self, ids: list[str] | None = None) -> str:
        selected = set(ids) if ids is not None else None
        return "\n\n".join(
            f"--- SKILL: {skill.id} ---\n{skill.content}"
            for skill in self.skills
            if selected is None or skill.id in selected
        )

    @staticmethod
    def _load(path: Path) -> Skill | None:
        text = path.read_text(encoding="utf-8")
        frontmatter = re.match(r"^---\r?\n(.*?)\r?\n---\r?\n", text, re.DOTALL)
        if not frontmatter:
            return None
        metadata: dict[str, str] = {}
        for line in frontmatter.group(1).splitlines():
            match = re.match(r"^(id|name|priority):\s*[\"']?([^\"']+?)[\"']?\s*$", line)
            if match:
                metadata[match.group(1)] = match.group(2)
        skill_id = metadata.get("id") or metadata.get("name")
        if not skill_id:
            return None
        try:
            priority = int(metadata.get("priority", 10))
        except ValueError:
            priority = 10
        return Skill(skill_id.replace("-", "_"), priority, text)