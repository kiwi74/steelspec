// The Victoria review: 26 questions and 12 statements for Blair, moved here from the claude.ai review page
// ("Blair's review and Inspector", 49 Victoria Ave, C1152) so answers are saved against real signed-in accounts.
// Wording is the page's wording as of 3 Dec 2026; question ids are the ids the 30 imported answers use, so
// an id must never be renamed or reused. The plan images are the page's crops of MDS sheets A-12 and A-16.

export interface ReviewOption {
  id: string;
  label: string;
}

export interface ReviewQuestion {
  id: string;
  tag: string;
  title: string;
  plain: string;
  ask: string;
  crops: string[];
  options: ReviewOption[];
  /** What SteelSpec does if the question is never answered. */
  dflt: string;
}

export interface ReviewStatement {
  id: string;
  statement: string;
}

export interface ReviewCrop {
  src: string;
  caption: string;
}

export const REVIEW_TITLE = "Victoria: review";
export const REVIEW_SUBTITLE = "49 Victoria Ave (C1152) · MDS plans A-12 and A-16 · 7/08/19 issue";

export const STATEMENT_OPTIONS: ReviewOption[] = [
  { id: "ok", label: "Correct" },
  { id: "wrong", label: "Not right" },
];

export const REVIEW_CROPS: Record<string, ReviewCrop> = {
  "a12_E01": {
    "src": "/review/victoria/a12_E01.png",
    "caption": "A-12, E-01: 310UC97 to 310UC158 (3)"
  },
  "a12_E06": {
    "src": "/review/victoria/a12_E06.png",
    "caption": "A-12, E-06: UC to Block Seating"
  },
  "a12_E07": {
    "src": "/review/victoria/a12_E07.png",
    "caption": "A-12, E-07: 150 SHS to 310UC97"
  },
  "a16_E08": {
    "src": "/review/victoria/a16_E08.png",
    "caption": "A-16, E-08: 310UC158 Seating"
  },
  "a16_E09": {
    "src": "/review/victoria/a16_E09.png",
    "caption": "A-16, E-09: 310UC118 to 150 SHS"
  },
  "a16_E15": {
    "src": "/review/victoria/a16_E15.png",
    "caption": "A-16, E-15: 310UC137 to 310UC158 (3)"
  },
  "a16_E16": {
    "src": "/review/victoria/a16_E16.png",
    "caption": "A-16, E-16: 250UC73 to 310UC137 (1)"
  },
  "a16_E18": {
    "src": "/review/victoria/a16_E18.png",
    "caption": "A-16, E-18: 250UC73 to 200UC46 (1)"
  },
  "a16_E21": {
    "src": "/review/victoria/a16_E21.png",
    "caption": "A-16, E-21: 200UC46 to 200UB22 (1)"
  },
  "a16_E26": {
    "src": "/review/victoria/a16_E26.png",
    "caption": "A-16, E-26: 200UC46 to Block Connection (1)"
  },
  "a16_E27": {
    "src": "/review/victoria/a16_E27.png",
    "caption": "A-16, E-27: UC to Block Seating"
  }
};

export const REVIEW_QUESTIONS: ReviewQuestion[] = [
  {
    "id": "seat-e27",
    "tag": "Q1",
    "title": "Seat length on E-27, where no seat is printed",
    "plain": "E-06 on A-12 prints a 200 seat. E-27 on A-16 prints no seat length. It gives a seating height of 2800, a 2/M16 chemset through a 6mm endplate with 150mm embedment, and a penetration for block reinforcement. We think E-27 applies to B11 and each B9. Your 19 Nov note says we may scale the seat off the block wall thickness (the core looks about 190, to be confirmed on the plans), show it in orange as a suggested, unconfirmed measurement, and flag it. Doing that on the E-27 drawing gives about 160. The same method on E-06 gives about 190 where the plan prints 200.",
    "ask": "What seat should we use for the beam ends that sit on E-27?",
    "crops": [
      "a16_E27",
      "a12_E06"
    ],
    "options": [
      {
        "id": "a",
        "label": "Use 200, the same as E-06"
      },
      {
        "id": "b",
        "label": "Use a different seat (put the number in the note)"
      },
      {
        "id": "c",
        "label": "Flag it: the engineer has to give it"
      },
      {
        "id": "d",
        "label": "Show the scaled suggestion (about 160) in orange, unconfirmed and flagged"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The scaled suggestion (about 160) is shown in orange as unconfirmed and the end is flagged, as in your 19 Nov note. It is never treated as printed."
  },
  {
    "id": "seat-e08",
    "tag": "Q2",
    "title": "Is the 75 on E-08 the seat?",
    "plain": "E-08 on A-16 is titled 310UC158 Seating. It shows a 75 dimension at the bearing, 2/M16 hold-down bolts, a reinforced concrete lintel, and a note to cut the web to suit the roof with the flange bent and welded back to the web. We think E-08 applies to B10 and B11. The dimension line for the 75 appears to run across the whole wall width, which scales to about 190, so we are not sure what the 75 measures.",
    "ask": "Is 75 the seat length for those ends?",
    "crops": [
      "a16_E08"
    ],
    "options": [
      {
        "id": "a",
        "label": "Yes, 75 is the seat"
      },
      {
        "id": "b",
        "label": "No, it is something else (say what in the note)"
      },
      {
        "id": "c",
        "label": "Flag it: the engineer has to give the seat"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Seat flagged. The 75 is not used as a seat."
  },
  {
    "id": "plate-owner",
    "tag": "Q3",
    "title": "Which beam's name goes on a plate shared by two beams?",
    "plain": "Plate codes are the plate number plus the beam name, counted per beam (p001rb15 is plate 1 on roof beam 15). On a connection like E-15, one plate sits between two beams.",
    "ask": "Which beam's name does that plate carry?",
    "crops": [
      "a16_E15"
    ],
    "options": [
      {
        "id": "a",
        "label": "The supported beam, the one that ends on the other"
      },
      {
        "id": "b",
        "label": "The supporting beam, the one it lands on"
      },
      {
        "id": "c",
        "label": "The beam the plate is welded to in the shop (say which in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Plate code left blank and flagged."
  },
  {
    "id": "title-suffix",
    "tag": "Q4",
    "title": "What does the number in brackets in a detail title mean?",
    "plain": "Most A-16 titles end in (1), for example 250UC73 to 200UC46 (1). E-01 on A-12 and E-15 on A-16 end in (3). The A-12 titles E-02, E-03 and E-04 have no number.",
    "ask": "What is the bracketed number?",
    "crops": [
      "a12_E01",
      "a16_E15",
      "a16_E18"
    ],
    "options": [
      {
        "id": "a",
        "label": "How many of that connection there are"
      },
      {
        "id": "b",
        "label": "A variant number of the same connection"
      },
      {
        "id": "c",
        "label": "A revision number"
      },
      {
        "id": "d",
        "label": "Something else (say what in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The number is ignored and the connection is flagged."
  },
  {
    "id": "title-order",
    "tag": "Q5",
    "title": "Does the order of the sections in a title say which beam ends on which?",
    "plain": "E-18 reads 250UC73 to 200UC46, and the 250UC73 (B1) is the beam that ends on the 200UC46 (B4). E-21 reads 200UC46 to 200UB22, but we read the 200UB22 (B6) as the one that ends on the 200UC46 (B3). So the order does not always match. E-20 reads 310UC118 to 310UC137, but the drawing puts the bolts on the 310UC137, so it disagrees too.",
    "ask": "Is the title order meant to say which beam is the supported one?",
    "crops": [
      "a16_E18",
      "a16_E21"
    ],
    "options": [
      {
        "id": "a",
        "label": "Yes: the first section named ends on the second (so E-21 needs checking)"
      },
      {
        "id": "b",
        "label": "No: the order means nothing, read it off the plan"
      },
      {
        "id": "c",
        "label": "Flag every case where they disagree"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Supported and supporting beams are read off the plan, and any title that disagrees is flagged."
  },
  {
    "id": "junction-list",
    "tag": "Q6",
    "title": "Is our list of bolted junctions right?",
    "plain": "We read these pairs from the plan geometry. Beam names are the plan's own.",
    "ask": "Is the list right?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The list is right"
      },
      {
        "id": "b",
        "label": "Something is wrong or missing (say what in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Junctions are marked unchecked and flagged."
  },
  {
    "id": "catalogue",
    "tag": "Q7",
    "title": "Catalogue sizes for the 2 mm rounding rule (R11)",
    "plain": "You said section shorthand can be rounded to the catalogue when it is within 2 mm, for UC and hollow sections but never timber. For example 250UB31 becomes 250UB31.4. To apply it we need the catalogue sizes for the UC and hollow sections.",
    "ask": "How do we get the UC and hollow catalogue sizes?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "I will paste the figures in the note"
      },
      {
        "id": "b",
        "label": "Use the Easy Steel catalogue (say which edition or link in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Sizes are used as printed and flagged. No rounding."
  },
  {
    "id": "shop-gap",
    "tag": "Q8",
    "title": "If the plans print nothing, may the shop drawings fill the gap?",
    "plain": "You said the plans always win and the shop drawings never override them. This is the case where the plans are silent, such as a web tip that isn't dimensioned to the supporting web.",
    "ask": "What should SteelSpec do when the plans print nothing?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "Always flag it. The shop is never used"
      },
      {
        "id": "b",
        "label": "Show the shop value beside the flag as a hint, but never use it"
      },
      {
        "id": "c",
        "label": "Use the shop value in some cases (say which in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Always flag it. The shop is never used."
  },
  {
    "id": "first-plate",
    "tag": "Q9",
    "title": "Which Victoria plate should we draw first, from the MDS plans only?",
    "plain": "E-07 on A-12 (150 SHS to 310UC97) and E-09 on A-16 (310UC118 to 150 SHS) are SHS post base plate details with 2/M20 chemset anchors. By your rule the chemset holes would be 24 mm. The earlier candidates came from the shop set, so they no longer count.",
    "ask": "Which plate is the best first test?",
    "crops": [
      "a12_E07",
      "a16_E09"
    ],
    "options": [
      {
        "id": "a",
        "label": "The SHS post base plate (E-07 / E-09)"
      },
      {
        "id": "b",
        "label": "A seat or bearing plate (name it in the note)"
      },
      {
        "id": "c",
        "label": "Another plate (name it in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "No first plate chosen."
  },
  {
    "id": "weld-notes",
    "tag": "Q10",
    "title": "Where do the MDS notes state weld size?",
    "plain": "You said yes to a 6 mm weld (R2) on Sarsfield. On Victoria the weld wording we have seen is on the shop set, which can't be a source. We have not found the weld size on the MDS steel notes. The MDS sheets do print \"All bolts to grade 8.8\".",
    "ask": "What do we do for weld size?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The MDS notes state it (say where in the note)"
      },
      {
        "id": "b",
        "label": "Keep 6 mm as the default and flag it as assumed"
      },
      {
        "id": "c",
        "label": "Flag only. No default"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "6 mm is assumed and flagged, as you answered for R2."
  },
  {
    "id": "e21-dims",
    "tag": "Q11",
    "title": "E-21 end dimensions: which ones apply?",
    "plain": "E-21 (200UC46 to 200UB22) prints 64 | 5 | 64 and 30 | 30 above the connection, not the usual 40 | 40. Your 19 Nov note says one measurement refers to a dotted line that means nothing, so we should revert to the 40 | 40 rule. It also says there is no need to assume 40 | 40 because the detail's own measurements are clear. Those read opposite ways, and the note also names other beams, so we are not sure which detail you meant.",
    "ask": "For E-21, which end dimensions should SteelSpec use?",
    "crops": [
      "a16_E21"
    ],
    "options": [
      {
        "id": "a",
        "label": "Use the 30 | 30 as printed"
      },
      {
        "id": "b",
        "label": "Ignore the dotted-line dimension and use the standard 40 | 40"
      },
      {
        "id": "c",
        "label": "Something else (put the numbers and which beam in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Neither is used. The end dimensions are flagged."
  },
  {
    "id": "seat-e26",
    "tag": "Q12",
    "title": "E-26: no seat is printed. May we show a scaled one, as for E-27?",
    "plain": "E-26 (200UC46 to a block wall, end plate with 2/M16 chemset bolts) prints no seat length. The 150 beside the bolt appears to be the embedment depth: it runs down the bolt, not across the wall, and the note beside it says 150mm embedment. On the drawing the wall measures about 190 across at 1:10 and the beam's end plate sits at the far face of the wall. The same scaling you described on 19 Nov would therefore give about 190, the full wall. On E-06 the same method gives about 190 where the plan prints 200, so a scaled seat can run about 10 mm under.",
    "ask": "For E-26, what should SteelSpec do about the seat?",
    "crops": [
      "a16_E26"
    ],
    "options": [
      {
        "id": "a",
        "label": "Show the scaled suggestion (about 190, the full wall) in orange, unconfirmed and flagged"
      },
      {
        "id": "b",
        "label": "Flag only. No seat value"
      },
      {
        "id": "c",
        "label": "Something else (put the number and where it comes from in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "No seat value is shown. The seat is flagged as not printed."
  },
  {
    "id": "anchors-e07",
    "tag": "Q13",
    "title": "E-07 and E-09 base plate: where are the two anchors?",
    "plain": "We drew the pilot plate from E-07 (A-12): a 6 mm base plate, 240 x 240 (E-07 prints 90 + 150 each way, with the 150 SHS post flush in one corner). E-09 draws a different shape, which is Q14. The note says 2/M20 chemset anchors, 70 mm minimum from the slab edge, orientated to fit within the wall. Neither detail dimensions where the two anchors sit, and the hole size we show is 24 (M20 + 4, your 17 Nov answer). We have not scaled the positions, because your 19 Nov permission to scale was for seats only, so the holes are left off the drawing and it stays marked not for fabrication.",
    "ask": "For these two anchors, what should SteelSpec do?",
    "crops": [
      "a12_E07"
    ],
    "options": [
      {
        "id": "a",
        "label": "Use a standard layout (put the edge distance and spacing in the note)"
      },
      {
        "id": "b",
        "label": "Flag only. Leave the holes off until the engineer gives positions"
      },
      {
        "id": "c",
        "label": "Scaling is fine for these holes too (they would be shown in orange, unconfirmed)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The holes are left off the drawing and flagged."
  },
  {
    "id": "plate-shape-e09",
    "tag": "Q14",
    "title": "E-07 and E-09 base plate: a full square or an L shape?",
    "plain": "E-07 (A-12) draws the SHS post base plate as a full square, 240 x 240 (90 + 150 each way). E-09 (A-16) draws the same envelope with a 90 x 90 corner removed at the top-left, an L shape, and carries an extra note: Baseplate seated within thresh rebate. E-09 prints the 90 | 150 across and only the 150 up the post, so the 90 depth of the cut-out is not printed there (it measures 90 on the drawing, which we have not used). Both details print the same 6 mm, the same 2/M20 chemset anchors and the same post. We drew the E-07 square and left the E-09 shape out.",
    "ask": "Are these two different plates, and which one goes at which post?",
    "crops": [
      "a12_E07",
      "a16_E09"
    ],
    "options": [
      {
        "id": "a",
        "label": "Two different plates: E-07 square for posts away from the threshold, E-09 L shape where the rebate is (say which posts in the note)"
      },
      {
        "id": "b",
        "label": "One plate: the square. E-09 is the same plate drawn with the rebate shown"
      },
      {
        "id": "c",
        "label": "One plate: the L shape (put the 90 cut-out size in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Only the E-07 square is drawn. The E-09 shape is flagged as a variant and not drawn."
  },
  {
    "id": "endplate-depth",
    "tag": "Q15",
    "title": "The 306 end plate under the 310UC: how deep is it, and where are the four bolts?",
    "plain": "Both E-07 and E-09 show a 6 mm end plate with 4/M20 bolts between the 150 SHS post and the 310UC. The detail prints 39 | 39 | 150 | 39 | 39 across it (the two numbers each side run together as 3939, but the dimension ticks show two 39s), so it is 306 wide. The plate is drawn edge-on, so how deep it runs along the beam is not printed anywhere on the detail, and the position of the bolts along that depth is not printed either. We drew the plate open-ended, with the depth marked not established, the hole size assumed at 22 (M20 + 2, your R1 answer), and the holes left off.",
    "ask": "For this end plate, what should SteelSpec do about the depth and the bolt layout?",
    "crops": [
      "a12_E07"
    ],
    "options": [
      {
        "id": "a",
        "label": "Flag only. Leave the depth and the bolt layout open until the engineer gives them"
      },
      {
        "id": "b",
        "label": "The plans give it somewhere else (say which sheet or detail in the note)"
      },
      {
        "id": "c",
        "label": "Use a standard (put the depth, bolt rows and spacing in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The end plate is drawn open-ended, depth not established, holes left off and flagged."
  },
  {
    "id": "repeat-names",
    "tag": "Q16",
    "title": "Repeated beams: the plan prints B2 five times. What does each one get called?",
    "plain": "You told us every member gets its own number, with no \"2 off\" rows (16 Nov). But the plan prints one name beside every repeat of a beam: B2 beside five different beams on A-16, B4 and B15 twice each on A-16, and B20 and B22 twice each on A-12. So the plan gives us one name and several beams, and SteelSpec has no individual name to print for the second, third and later B2. Today it does not guess: where a name is shared it lists every beam printed with that name (each with its place on the sheet) and the schedule row stays flagged until a person says which beam it is.",
    "ask": "For beams that share a plan name, what should tell them apart on the schedule and in the plate codes?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "A number added in plan order, B2-1, B2-2 and so on (say which order in the note, for example left to right, then top to bottom)"
      },
      {
        "id": "b",
        "label": "Where the beam sits (say the form in the note, for example B2 between grid C and D)"
      },
      {
        "id": "c",
        "label": "The engineer's plans give each one a number somewhere else (say where in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The schedule row stays flagged. SteelSpec lists every beam printed with that name and a person says which one the row is; nothing is chosen automatically and no name is invented."
  },
  {
    "id": "mark-policy",
    "tag": "Q17",
    "title": "Fabrication marks: does SteelSpec put a mark on each piece, and how is it made up?",
    "plain": "Every member on the shop sheet has a place for its fabrication mark, the mark the shop puts on the piece so it can be found again. You told us beams are named as on the plans (B24, RB2) and never by shop mark (16 Nov), and that a plate code is the plate number plus the beam name (p001rb15). Nobody has said either of those is the fabrication mark, so SteelSpec has not treated them as one. Today every member prints FABRICATION MARK NOT ASSIGNED. SteelSpec will not make a mark up from the plan name, the drawing number or the order the members come in. It would print a mark only under a mark structure that a named person has approved. Your answer here is recorded as yours, with the date, and the sheet would then say who confirmed the mark and that their authority has not been verified.",
    "ask": "If SteelSpec prints a fabrication mark, what should it be?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The plan name is the mark for a beam and the plate code is the mark for a plate (B24, p001rb15), and nothing else is added. A name shared by several beams stays flagged (Q16)"
      },
      {
        "id": "b",
        "label": "A separate mark made up of a type letter and a number, for example B001, C001, P001 (say the letters and the order of numbering in the note)"
      },
      {
        "id": "c",
        "label": "The shop gives its own marks. SteelSpec prints no mark and the sheet keeps saying not assigned"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Every member prints FABRICATION MARK NOT ASSIGNED. No mark is made up from a plan name, a drawing number or an order."
  },
  {
    "id": "confirm-deduction",
    "tag": "Q18",
    "title": "End deductions: what counts as a confirmation before SteelSpec gives a cut length?",
    "plain": "A cut length is the overall length less a deduction at each end. You told us (17 Nov) that the deduction at a bolted end comes only from that connection's own printed E-xx detail and varies from detail to detail. SteelSpec now has an optional check that gives a cut length only when both ends have a deduction that a named person has confirmed, with their name and the date. The deductions that come from this page have their source (the E-xx detail) but no named confirmation, so with the check on, a beam whose ends came from this page shows no cut length and says which end is not confirmed. The check is off unless it is switched on, and sheets built without it are unchanged. Whatever you choose applies to the one connection detail that was confirmed, not to other connections of the same kind.",
    "ask": "What should count as a named confirmation of an end deduction?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "My answer on a question card about that connection counts, using my name and the date it was recorded"
      },
      {
        "id": "b",
        "label": "Only when I mark the deduction value itself as correct, one value at a time (the page has no confirm button for this yet, so one would be added)"
      },
      {
        "id": "c",
        "label": "A page answer is not enough. Someone confirms each deduction outside this page (say who and how in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "With the check on, no cut length is given where an end deduction has no named confirmation, and the sheet names the end that is not confirmed. Nothing is assumed."
  },
  {
    "id": "weld-unsized",
    "tag": "Q19",
    "title": "Welds the MDS details show or mention but do not size: what should SteelSpec do?",
    "plain": "Correction, 30 Nov: an earlier version of this card said no detail prints a weld size. That was wrong. We had read only the written notes and missed the weld symbols drawn on the details: E-07 and E-09 each have two, and E-21 has one (22 Jan 2020 issue). Each is a fillet marked 6 with the all-round circle. The symbols do not tell us which side of the joint, which two parts, or how long, and no written note prints a weld size. Two details use weld wording. E-06B (200UC to 310UC) is titled as a butt weld, with no weld type, size or length beside it. E-08 says \"Cut web to suit roof. Flange to be bent and welded back to web\", with no size. The plate details (E-07 and E-09) print the base plate, the end plate and their bolts and anchors, and no weld wording at all. SteelSpec now reads the drawn symbol as a printed 6 mm, not an assumed one, but makes no weld record until the side, the two parts and the length are known, so none is made for Victoria yet. This is separate from Q10, which asks where the MDS notes state a general fillet weld size. Your R2 answer for Sarsfield was a 6 mm fillet default, flagged as assumed.",
    "ask": "For welds the plans show or mention but do not size, what should SteelSpec print?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The MDS sheets do state it somewhere (say where, for example a general note, in the note)"
      },
      {
        "id": "b",
        "label": "Use the 6 mm fillet default (R2), flagged as assumed, only for fillet welds. A butt weld (E-06B) and the bent-and-welded flange (E-08) stay unsized and flagged"
      },
      {
        "id": "c",
        "label": "Flag only. Print the weld as the plan words it, with no size, and ask the engineer (say which welds need a question to MDS in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Where a symbol prints a size, that printed size is shown. Any other weld is shown as the plan words it and flagged as not sized. Nothing is assumed."
  },
  {
    "id": "seat-e08-again",
    "tag": "Q20",
    "title": "E-08: flag the seat, or use the scaled method?",
    "plain": "On Q2 you picked 'Flag it: the engineer has to give the seat', and in the note you wrote that the 75mm runs from the inside edge of the wall to the hole centre and that we should use the same scaled method as the previous question. Those two point different ways, so we have applied neither. If the 75 is the wall edge to the hole centre, it is not a seat length, so any seat would come from scaling the wall, as on E-27 and E-26 (orange, unconfirmed).",
    "ask": "Which do you want on E-08?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "Show a scaled seat in orange, unconfirmed and flagged, as on E-27. The 75 is kept as the wall edge to hole centre dimension"
      },
      {
        "id": "b",
        "label": "Flag only. No seat value. The 75 is kept as the wall edge to hole centre dimension"
      },
      {
        "id": "c",
        "label": "Something else (say what in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "No seat value on E-08, flagged. The 75 is not used as a seat."
  },
  {
    "id": "plate-owner-again",
    "tag": "Q21",
    "title": "Shared plate: which beam's name, in words?",
    "plain": "On Q3 you picked 'The beam the plate is welded to in the shop' and wrote 'b11... 310uc158'. We cannot tell whether that is an example, a rule, or a beam on the plans. Where two beams share one plate, the plate code is the plate number plus one beam name (for example p001rb15), so we need a rule we can apply from the plans alone.",
    "ask": "Which beam's name goes on a shared plate?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The supported beam, the one that ends on the other (say in the note which beam that is in your B11 / 310UC158 example)"
      },
      {
        "id": "b",
        "label": "The supporting beam, the one it lands on (say in the note which beam that is in your B11 / 310UC158 example)"
      },
      {
        "id": "c",
        "label": "Another rule (say it in the note, and what B11 and the 310UC158 are in your example)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "A shared plate keeps its flag. Nothing is chosen and no name is invented."
  },
  {
    "id": "repeat-order",
    "tag": "Q22",
    "title": "Repeated beams: which numbering order, exactly?",
    "plain": "On Q16 you picked a number added in plan order and wrote 'left to right or top to bottom'. Two people have to get the same numbers, so we need one order.",
    "ask": "Which order numbers B2-1, B2-2 and so on?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "Along each row from left to right, taking the rows from top to bottom"
      },
      {
        "id": "b",
        "label": "Down each column from top to bottom, taking the columns from left to right"
      },
      {
        "id": "c",
        "label": "It depends (say in the note when to use which)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "Repeated beams get no number. The row stays flagged and a person says which beam it is."
  },
  {
    "id": "junction-e21",
    "tag": "Q23",
    "title": "Bolted junction list: E-21 and E-26D",
    "plain": "On Q6 you said the list is wrong and wrote 'B6 to B3, E-21 is wrong, it is E 26D, because the detail circle captures those two beams; the two beams in E21 are B6 and B2'. We read that as two corrections: E-26D joins B6 to B3, and E-21 joins B6 to B2. We have not changed the list yet. Our reader knows E-26, not an E-26D.",
    "ask": "Is that reading right, and where is E-26D on the plans?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "Yes: E-21 is B6 to B2, and E-26D is B6 to B3 (say the sheet and where E-26D is drawn in the note)"
      },
      {
        "id": "b",
        "label": "Not quite (write the correct rows, detail then beam to beam, in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The list stays as it is and the E-21 entry stays flagged."
  },
  {
    "id": "e18-formula",
    "tag": "Q24",
    "title": "E-18: the 40 + 40 + 10 mm formula",
    "plain": "On the E-18 statement you marked 'Not right' and wrote: 'steel spec adds the 40 and 40 measurements and allows for a 10mm gap from the cropped flange of B1 to the edge of the nearest flange of beam 4, use this formula where possible'. We want to use it but need to be sure which beams B1 and beam 4 are on E-18, and whether the 10 mm is a rule for every cropped-flange end or only here. The 10 mm is not printed on the plans, so it would show in orange as an assumed value.",
    "ask": "Which beams are B1 and beam 4 on E-18, and where does the 10 mm apply?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "The 10 mm gap is a fixed rule for every cropped-flange end (say which beams B1 and beam 4 are on E-18 in the note)"
      },
      {
        "id": "b",
        "label": "The 10 mm is for E-18 only (say which beams B1 and beam 4 are in the note)"
      },
      {
        "id": "c",
        "label": "Something else (write the formula in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "E-18 stays flagged and no web tip distance is worked out."
  },
  {
    "id": "catalogue-edition",
    "tag": "Q25",
    "title": "Easy Steel catalogue: which edition?",
    "plain": "On Q7 you chose the Easy Steel catalogue and wrote 'online edition'. The 2 mm rounding rule (R11) needs section sizes from one named source, so we can say where every figure came from.",
    "ask": "Which edition or link, or will you paste the figures?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "I will put the link or the edition and year in the note"
      },
      {
        "id": "b",
        "label": "I will paste the figures in the note"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "The R11 rounding is not applied and the sizes stay flagged."
  },
  {
    "id": "plates-confirm",
    "tag": "Q26",
    "title": "The three plate sheets: end plate depth, E-09 notch, anchor holes",
    "plain": "We drew the sheets from your answers to Q13, Q14 and Q15. Everything we measured or assumed is orange and marked unconfirmed. Three things are our reading, so please check them. (1) End plate (Q15): you said use a standard and keep the same 39/39 border from the 150x6 SHS. You gave no depth, so we read it as the printed width chain 39 + 39 + 150 + 39 + 39 applied in the depth direction too: a 306 x 306 plate with the four M20 bolts 39 in from each edge (22 mm holes). (2) E-09 plate (Q14): the L shape has a 90 x 90 corner removed at top left and is 240 x 240 overall. E-09 prints none of that, so we measured it off the drawing. The 90 along the top matches the printed 90 beside the post. (3) Anchor holes (Q13): the plans draw both anchor symbols. We measured their centres off the drawing, 45 from the left edge and 75 up from the bottom, and 165 from the left edge and 195 up from the bottom, on both E-07 and E-09 (the drawn circle is 24 mm).",
    "ask": "Are those three readings right?",
    "crops": [],
    "options": [
      {
        "id": "a",
        "label": "All three are right"
      },
      {
        "id": "b",
        "label": "The end plate is not 306 x 306 with bolts 39 in from each edge (write the depth and the bolt positions in the note)"
      },
      {
        "id": "c",
        "label": "The E-09 notch or overall size is different (write it in the note)"
      },
      {
        "id": "d",
        "label": "The anchor positions are different (write them in the note)"
      },
      {
        "id": "call",
        "label": "Needs a call"
      }
    ],
    "dflt": "All of it stays orange and unconfirmed, the sheets keep the NOT FOR FABRICATION banner, and nothing from these sheets goes into a schedule."
  }
];

export const REVIEW_STATEMENTS: ReviewStatement[] = [
  {
    "id": "c-dims",
    "statement": "Always measure from the dimensions on the plans. If there isn't enough information, flag it. (16 Nov)"
  },
  {
    "id": "c-names",
    "statement": "Beams are named as on the MDS plans (B24, RB2), never by shop mark. (16 Nov)"
  },
  {
    "id": "c-individual",
    "statement": "Every member is numbered individually. There are no \"2 off\" rows, and identical or mirrored beams get their own numbers. (16 Nov)"
  },
  {
    "id": "c-platecode",
    "statement": "A plate code is the plate number plus the beam name, counted per beam: p001rb15, p002rb15, p001rb16. (16 and 17 Nov)"
  },
  {
    "id": "c-setback",
    "statement": "There is no fixed setback at bolted beam-to-beam ends. Each connection follows its own printed E-xx detail. The 80 mm the shop uses is not a rule. (17 Nov)"
  },
  {
    "id": "c-e18",
    "statement": "On E-18 the beam's end is the web, with the flanges cropped back. The detail does not dimension the web tip to the supporting web, so SteelSpec flags it and does not work it out. (19 Nov)"
  },
  {
    "id": "c-chemset",
    "statement": "Chemset holes are the bolt size plus 4 mm, taken from the MDS plans: M20 gives 24 and M16 gives 20. The shop's base plate sheets are ignored. (17 Nov)"
  },
  {
    "id": "c-holes",
    "statement": "M24 bolts get 26 mm holes (R1), and the other sizes follow the standard hole table. (9 and 17 Nov)"
  },
  {
    "id": "c-grade",
    "statement": "Steel grade 300 covers all sections and plates unless the engineer's notes say otherwise. (16 Nov)"
  },
  {
    "id": "c-plans",
    "statement": "The plans decide. A measurement off the Fabrication Solutions drawings never replaces or overrides them. (19 Nov)"
  },
  {
    "id": "c-scaled",
    "statement": "Where a seat is not printed (E-27, E-26), SteelSpec may scale it off the block wall thickness (about 190, to be confirmed on the plans), show the number in orange as a suggested, unconfirmed measurement, and flag it. (19 Nov)"
  },
  {
    "id": "c-cutlength",
    "statement": "Cut length is the physical beam from end to end, with no plates welded to it counted. Overall length is the beam with any plates welded to its ends. (19 Nov)"
  }
];
