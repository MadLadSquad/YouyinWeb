# YouyinWeb
[![MIT license](https://img.shields.io/badge/License-MIT-blue.svg)](https://lbesson.mit-license.org/)
[![Discord](https://img.shields.io/discord/717037253292982315.svg?label=&logo=discord&logoColor=ffffff&color=7389D8&labelColor=6A7EC2)](https://discord.gg/4wgH8ZE)

The source code for the Youyin website: the app, served from its locale directories (`/en_US/`, `/bg_BG/`,
`/ro_RO/`), and its English landing page at the site root, which first-time visitors see before they open the app.

## About Youyin
Youyin is a language learning platform focused on helping you learn how to write the characters in your language's writing system. For the 1.0
release we plan on supporting the following scripts:
- [x] Unified Chinese Characters
- [x] Japanese-only Kanji
- [x] Katakana
- [x] Hiragana
- [ ] Latin
- [ ] Cyrillic
- [ ] Armenian
- [ ] Georgian
- [ ] Runic
- [x] Greek
- [ ] Arabic
- [x] Zhuyin/BoPoMoFo
- [ ] Hebrew
- [ ] Devanagari
- [ ] Bengali

## Developing and building the project
The project is a classic multipage application that uses standard HTML, CSS and vanilla Javascript, more information can be found 
on the [wiki](https://github.com/MadLadSquad/YouyinWeb/wiki/) or on the 
[MadLadSquad site](https://madladsquad.com/docs/YouyinWeb/Home).

## Credits
This project uses the following third party libraries, fonts and data:
1. [Hanzi Writer](https://github.com/chanind/hanzi-writer) (MIT)
1. [Driver.js](https://github.com/kamranahmedse/driver.js) (MIT)
1. [Twemoji](https://github.com/jdecked/twemoji) (MIT code, CC BY 4.0 graphics)
1. [Ubuntu Font](https://github.com/fontsource/font-files/tree/main/fonts/google/ubuntu) via Fontsource (Ubuntu Font Licence 1.0)
1. [hanzi-writer-data](https://github.com/chanind/hanzi-writer-data) / [Make Me a Hanzi](https://github.com/skishore/makemeahanzi) (Arphic Public License)
1. [AnimCJK](https://github.com/parsimonhi/animCJK) (Arphic Public License, LGPL-3.0)
1. [Twemoji Mozilla](https://github.com/mozilla/twemoji-colr) (CC BY 4.0), cut down for the landing page's flags and emoji

The full list, with every license text, is published on the site's
[open-source licenses page](https://youyin.madladsquad.com/en_US/licenses/), generated from
[`data/licenses.yaml`](data/licenses.yaml).
