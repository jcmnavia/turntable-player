import {describe, expect, it} from 'vitest';
import {freeArea, type ScreenRect} from './freeArea';

const rect = (left: number, top: number, right: number, bottom: number): ScreenRect => ({
  left,
  top,
  right,
  bottom,
});

/** The deck seen from the front: about one and a half times as wide as high. */
const DECK = 0.72 / 0.46;

describe('the part of the screen the interface leaves free', () => {
  it('is the whole screen when nothing is in the way', () => {
    expect(freeArea(1280, 720, [], DECK)).toEqual(rect(0, 0, 1280, 720));
  });

  it('ends a little above a row of buttons along the bottom', () => {
    expect(freeArea(390, 844, [rect(16, 700, 374, 828)], DECK)).toEqual(rect(0, 0, 390, 692));
  });

  it('goes beside a card in the corner of a wide screen', () => {
    const card = rect(16, 552, 336, 704);
    expect(freeArea(1280, 720, [card], DECK)).toEqual(rect(344, 0, 1280, 720));
  });

  it('goes above the same card on a tall screen', () => {
    const card = rect(16, 1012, 336, 1164);
    expect(freeArea(820, 1180, [card], DECK)).toEqual(rect(0, 0, 820, 1004));
  });

  it('gives a tall subject the height and a wide one the width', () => {
    // A column down the right side and a band along the bottom.
    const column = rect(900, 0, 1280, 720);
    const band = rect(0, 600, 1280, 720);
    const corner = rect(0, 0, 200, 100);
    expect(freeArea(1280, 720, [column, band, corner], 0.25)).toEqual(rect(208, 0, 892, 592));
    expect(freeArea(1280, 720, [column, band, corner], 4)).toEqual(rect(0, 108, 892, 592));
  });

  it('fits between buttons at the top and a card and buttons at the bottom', () => {
    const top = rect(130, 16, 374, 60);
    const actions = rect(16, 560, 374, 604);
    const chips = rect(16, 610, 374, 654);
    const card = rect(16, 664, 374, 828);
    expect(freeArea(390, 844, [top, actions, chips, card], DECK)).toEqual(rect(0, 68, 390, 552));
  });

  it('keeps to the middle of the screen where that costs the subject little', () => {
    // A phone on its side: views top left, buttons top right, card bottom left, actions bottom
    // right. The corner above the card would show the deck a twelfth larger, pushed to the edge.
    const views = rect(16, 16, 350, 60);
    const buttons = rect(584, 16, 828, 60);
    const card = rect(16, 294, 336, 374);
    const actions = rect(348, 278, 828, 374);
    const all = [views, buttons, card, actions];
    expect(freeArea(844, 390, all, DECK)).toEqual(rect(0, 68, 844, 270));
  });

  it('takes the roomier of two parts that show the subject at much the same size', () => {
    // The same phone, as the app measures it: the views reach four pixels lower than the
    // buttons. Beside them the crates would be shown a hair larger, squeezed to the right.
    const views = rect(12, 12, 344, 64);
    const buttons = rect(584, 16, 828, 60);
    const hint = rect(348, 322, 828, 374);
    const crates = 0.84 / 0.6;
    expect(freeArea(844, 390, [views, buttons, hint], crates)).toEqual(rect(0, 72, 844, 314));
  });

  it('goes to the side all the same when the middle would cost the subject too much', () => {
    // The same phone with a panel down its right side: only the left is free.
    const views = rect(16, 16, 350, 60);
    const buttons = rect(584, 16, 828, 60);
    const card = rect(16, 294, 336, 374);
    const sheet = rect(348, 68, 828, 374);
    expect(freeArea(844, 390, [views, buttons, card, sheet], DECK)).toEqual(rect(0, 68, 340, 286));
  });

  it('ignores what lies off the screen or has no size', () => {
    const off = rect(-300, 100, -10, 400);
    const flat = rect(100, 300, 500, 300);
    expect(freeArea(1280, 720, [off, flat], DECK)).toEqual(rect(0, 0, 1280, 720));
  });

  it('cuts an obstacle that hangs over the edge down to the screen', () => {
    expect(freeArea(1280, 720, [rect(-40, 600, 2000, 900)], DECK)).toEqual(rect(0, 0, 1280, 592));
  });

  it('gives up and takes the whole screen when only a sliver is left', () => {
    // A sheet over all but the top tenth.
    expect(freeArea(320, 568, [rect(0, 60, 320, 568)], DECK)).toEqual(rect(0, 0, 320, 568));
    // A strip a fifth of the height is still worth having.
    expect(freeArea(390, 844, [rect(0, 180, 390, 844)], DECK)).toEqual(rect(0, 0, 390, 172));
  });
});
