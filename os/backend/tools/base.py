"""
Base Tool — Abstract base class for all agent tools.
"""

from abc import ABC, abstractmethod
from typing import Any
from config import Settings


class BaseTool(ABC):
    name: str = ""
    description: str = ""
    parameters: dict = {}

    def __init__(self, settings: Settings):
        self.settings = settings

    @abstractmethod
    async def execute(self, **kwargs) -> Any:
        """Execute the tool and return the result."""
        ...

    def schema(self) -> dict:
        """Return JSON schema for the LLM to understand this tool."""
        return {
            "name": self.name,
            "description": self.description,
            "parameters": self.parameters,
        }
