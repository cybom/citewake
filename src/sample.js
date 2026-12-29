import { notebook } from "./notebook.js";

/** Everything in this notebook is fictional, including the ferry operator. */
export function sample(lang = "en") {
  const zh = lang === "zh";
  const schedule = zh
    ? "北湾渡轮 · 夏季时刻表\n\n夜间渡轮每隔 30 分钟从北码头发出。\n末班船从北码头发出的时间为 23:40。\n请在开船前 5 分钟到达登船口。\n遇大雾时，船长可能暂停航行。"
    : "North Bay Ferry · Summer timetable\n\nNight ferries depart from North Pier every 30 minutes.\nThe last ferry leaves North Pier at 23:40.\nPlease reach the gate 5 minutes before departure.\nThe captain may suspend crossings in heavy fog.";
  const rules = zh
    ? "乘客须知\n\n允许携带折叠自行车登船，无需额外付费。\n露天甲板可供轮椅使用者通行。\n乘客不可携带电动滑板车登船。\n船上设有饮水机。"
    : "Passenger handbook\n\nFolding bicycles travel free of charge.\nThe outdoor deck has wheelchair access.\nElectric scooters are not permitted on board.\nA drinking water station is available on board.";
  const fares = zh
    ? "票价与购票\n\n成人单程票价为 12 元。\n每名持票成年人可免费携带一名六岁以下儿童。\n可在候船厅购买纸质船票。"
    : "Tickets & fares\n\nA single adult ticket costs $12.\nOne child under six travels free with a paying adult.\nPaper tickets are available in the terminal.";
  const claims = zh
    ? [
        ["夜间渡轮每隔 20 分钟发一班。", "S1", "夜间渡轮每隔 20 分钟从北码头发出。"],
        ["北码头的末班船在 23:40 发出。", "S1", "末班船从北码头发出的时间为 23:40。"],
        ["成人单程票价为 18 元。", "S3", "成人单程票价为 12 元。"],
        ["乘客可以携带电动滑板车登船。", "S2", "乘客不可携带电动滑板车登船。"],
        ["折叠自行车可免费登船。", "S1", "允许携带折叠自行车登船，无需额外付费。"],
        ["乘客能在候船厅购买纸质船票。", "S3", "可在候船厅购买纸质船票。"],
      ]
    : [
        [
          "Night ferries run every 20 minutes.",
          "S1",
          "Night ferries depart from North Pier every 20 minutes.",
        ],
        [
          "The last ferry leaves North Pier at 23:40.",
          "S1",
          "The last ferry leaves North Pier at 23:40.",
        ],
        ["An adult ticket costs $18.", "S3", "A single adult ticket costs $12."],
        [
          "Electric scooters are permitted on board.",
          "S2",
          "Electric scooters are not permitted on board.",
        ],
        ["Folding bicycles travel free.", "S1", "Folding bicycles travel free of charge."],
        [
          "Passengers can buy paper tickets in the terminal.",
          "S3",
          "Paper tickets are available in the terminal.",
        ],
      ];
  return notebook({
    title: zh ? "回家的最后一班渡轮" : "The last ferry home",
    question: zh
      ? "北码头的末班船是几点？成人单程票多少钱？"
      : "When does the last ferry leave North Pier and how much is an adult ticket?",
    sources: [
      {
        id: "S1",
        title: zh ? "夏季时刻表" : "Summer timetable",
        text: schedule,
        previous: schedule.replace("30", "20"),
      },
      { id: "S2", title: zh ? "乘客须知" : "Passenger handbook", text: rules },
      { id: "S3", title: zh ? "票价与购票" : "Tickets & fares", text: fares },
    ],
    claims: claims.map(([claim, source, quote]) => ({ claim, source, quote })),
  });
}
