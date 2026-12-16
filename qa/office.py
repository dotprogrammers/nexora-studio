"""Run the public office checks against the currently shipped floor."""
import argparse
from pathlib import Path
from full_office import run

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', default='https://studio.cuteadmoa.site')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--browser', choices=['chrome', 'webkit', 'both'], default='chrome')
    parser.set_defaults(fixture=None, expected=29)
    raise SystemExit(run(parser.parse_args()))
