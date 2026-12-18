#!/usr/bin/env python3
"""Builds data/pronunciation/cmudict-vowels.txt from the CMU Pronouncing Dictionary.

Usage: python3 scripts/build-vowel-dictionary.py path/to/cmudict.dict
(get cmudict.dict from https://github.com/cmusphinx/cmudict)

Each line keeps only what read-aloud needs: the vowel sounds of a word, so a
sound said on its own ("kuh, iii, tuh") can play short i for "kit" and long i
for "kite".
"""
import re
import sys

CLASSES = {"AE": "a", "EH": "e", "IH": "i", "AA": "o", "AO": "o", "EY": "A", "IY": "E", "AY": "I", "OW": "O", "UW": "U"}

def main(source: str) -> None:
    words = {}
    for line in open(source, encoding="utf-8"):
        line = line.split("#")[0].strip()
        if not line:
            continue
        word, *phones = line.split()
        if "(" in word or not re.fullmatch(r"[a-z]+(?:'[a-z]+)?", word):
            continue
        vowels = [p for p in phones if p[-1].isdigit()]
        if not vowels:
            continue
        codes, stress = "", None
        for index, vowel in enumerate(vowels):
            base, level = vowel[:-1], vowel[-1]
            codes += ("u" if level != "0" else "x") if base == "AH" else CLASSES.get(base, "x")
            if level == "1" and stress is None:
                stress = index
        words[word] = f"{codes}{stress or 0}" if len(vowels) > 1 else codes
    with open("data/pronunciation/cmudict-vowels.txt", "w", encoding="utf-8") as out:
        out.write("# Vowel sounds of each word, from the CMU Pronouncing Dictionary (see LICENSE.txt).\n")
        out.write("# Source: https://github.com/cmusphinx/cmudict (cmudict.dict). Regenerate with scripts/build-vowel-dictionary.py.\n")
        out.write("# word<space>one letter per vowel: a e i o u short; A E I O U long; x other or unstressed; then the stressed vowel's index for words with more than one vowel.\n")
        for word in sorted(words):
            out.write(f"{word} {words[word]}\n")

if __name__ == "__main__":
    main(sys.argv[1])
