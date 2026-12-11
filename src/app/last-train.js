/** Built-in sample supplied to the same play/share flows as any other record. */
export const lastTrainSample = {
  id: "CASE-LAST-TRAIN-01", sceneCase: "last-train@1",
  title: "末班车后", label: "可调查样章 · 新手", genre: "horror",
  place: "旧地铁站厅", dimension: "镜像层", fear: "空间与方向",
  task: "确认值班员身份并离站", type: "规则怪谈", size: "小型副本",
  difficulty: "微恐", style: "都市怪谈",
  image: "/assets/scenes/last-train/concourse.webp",
  intro: "末班车已停。值班室没有开门，红色对讲机里却有人催你下楼。",
  mechanism: "站厅的倒影多出一层时，广播可以模仿值班员，但会把纸质值班簿上的禁令念反。",
  truth: "第二盏灯属于倒影中的站台。假值班员不能跨进真实站厅，只能让乘客自己下楼。",
  reward: "站厅值班簿的留档页",
  cost: "离开后，你仍记得一个本站没有的站名。",
  rules: ["不要走进倒影中有两盏灯的楼梯。", "听见对讲机里的撤离指令，先核对纸质值班记录。"],
  entities: [{ name: "值班员", form: "对讲机里有人说话，值班室的磨砂玻璃后一直没人走动", behavior: "反复催促乘客往下走", tell: "它把值班簿上的「不要」念成了「可以」" }],
  endings: [
    { title: "勘验完成", condition: "看清现场，掌握真相", text: "你把多出的那一层和对讲机的谎话记入档案，从地面通道离站。" },
    { title: "赶在卷帘门前", condition: "稳妥离开", text: "你绕开下行闸机。到街上时，身后那盏白灯仍亮在积水里。" },
    { title: "查无此站", condition: "多次冒险，线索不足", text: "你听见报站，车窗里却映出你刚刚离开的值班室。" },
  ],
};
