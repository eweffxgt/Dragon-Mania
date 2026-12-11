/* 繁育：元素组合规则
   1) 从父母双方的元素里排除 古代 / 霸主 / 神圣
   2) 剩下的元素取并集，作为允许的元素池
   3) 元素集合完全落在池子里的龙，就是可繁育结果
   4) 父母含有 古代 / 霸主 / 神圣 的元素不参与（但也不禁止繁育）
*/
const BREED = {
  EXCLUDE: ['ancient', 'overlord', 'holy'],
  LEFT_SLOTS: 4,
  RIGHT_SLOTS: 4,
  RESULT_SLOTS: 6,

  /* 参与繁育的元素池 */
  poolOf: function (a, b) {
    var pool = [];
    [a, b].forEach(function (d) {
      if (!d || !d.elements) return;
      d.elements.forEach(function (e) {
        if (BREED.EXCLUDE.indexOf(e) >= 0) return;
        if (pool.indexOf(e) < 0) pool.push(e);
      });
    });
    return pool;
  },

  /* 可繁育结果列表（含未解锁的龙）
     规则：
       1) 子代元素必须都在父母任意一方的元素里出现（不存在父母没有的元素）
       2) 子代必须同时与两个父母各有至少一个共同元素
       3) 父母同名也允许（如 微风龙 × 微风龙 → 微风龙）
  */
  candidates: function (a, b) {
    if (!a || !b || !a.elements || !b.elements) return [];
    var union = a.elements.concat(b.elements);
    return GUIDE_DEX.filter(function (d) {
      if (!d || !d.elements || !d.elements.length) return false;
      var i;
      for (i = 0; i < d.elements.length; i++) {
        if (union.indexOf(d.elements[i]) < 0) return false;
      }
      /* 结果里不能出现 古代 / 霸主 / 神圣 */
      for (i = 0; i < d.elements.length; i++) {
        if (BREED.EXCLUDE.indexOf(d.elements[i]) >= 0) return false;
      }
      var shareA = false, shareB = false;
      for (i = 0; i < d.elements.length; i++) {
        if (a.elements.indexOf(d.elements[i]) >= 0) shareA = true;
        if (b.elements.indexOf(d.elements[i]) >= 0) shareB = true;
      }
      return shareA && shareB;
    });
  },

  /* 随机取一个结果 */
  roll: function (a, b) {
    var list = BREED.candidates(a, b);
    if (!list.length) return null;
    return list[Math.floor(Math.random() * list.length)];
  }
};
