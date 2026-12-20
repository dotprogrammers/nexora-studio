#!/usr/bin/env python3
"""Use the same Nexora Studio icon renderer for mobile, desktop and the web."""
from pathlib import Path
from runpy import run_path


if __name__ == '__main__':
    renderer = Path(__file__).resolve().parents[2] / 'brand/generate-icons.py'
    run_path(str(renderer))['generate_clients']()
