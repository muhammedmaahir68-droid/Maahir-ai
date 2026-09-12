"""
Smoke test — verifies the backend can:
1. Import all modules without errors
2. Connect to Gemini and get a response
3. List available tools

Run from backend/ directory:
  python smoke_test.py
"""

import asyncio
import sys
import os

# Fix Windows encoding
sys.stdout.reconfigure(encoding='utf-8') if hasattr(sys.stdout, 'reconfigure') else None
os.environ["PYTHONIOENCODING"] = "utf-8"

# Add backend dir to path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

# 1. Import test
print("[TEST 1] Testing imports...")
try:
    from config import Settings
    from models.router import ModelRouter
    from tools.registry import ToolRegistry
    from memory.manager import MemoryManager
    print("  PASS: All imports OK")
except ImportError as e:
    print(f"  FAIL: Import error: {e}")
    sys.exit(1)

settings = Settings()

# 2. Gemini API test
print("\n[TEST 2] Testing Gemini API connection...")
async def test_gemini():
    router = ModelRouter(settings)
    try:
        result = await router.complete(
            system="You are a test bot. Be very brief.",
            messages=[{"role": "user", "content": "Say exactly: BACKEND OK"}],
            temperature=0.0,
        )
        print(f"  PASS: Gemini responded: {result.strip()[:80]}")
        return True
    except Exception as e:
        print(f"  FAIL: Gemini error: {e}")
        return False

gemini_ok = asyncio.run(test_gemini())

# 3. Tool registry test
print("\n[TEST 3] Testing tool registry...")
try:
    registry = ToolRegistry(settings)
    tools = registry.list_names()
    print(f"  PASS: {len(tools)} tools registered: {', '.join(tools)}")
except Exception as e:
    print(f"  FAIL: {e}")

# 4. Web search test
print("\n[TEST 4] Testing web search (DuckDuckGo)...")
async def test_search():
    from tools.web_search import WebSearchTool
    tool = WebSearchTool(settings)
    try:
        result = await tool.execute("Python programming", max_results=2)
        if result and len(result) > 50:
            print(f"  PASS: Web search working ({len(result)} chars returned)")
        else:
            print(f"  WARN: Short result: {result[:100]}")
    except Exception as e:
        print(f"  WARN: Search error: {e}")

asyncio.run(test_search())

print("\n" + "="*50)
if gemini_ok:
    print("BACKEND IS READY - run: python main.py")
else:
    print("WARN: Check errors above before starting server")
