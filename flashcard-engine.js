(function(root){
  const intervals={red:{turns:2,ms:30000},yellow:{turns:5,ms:300000},green:{turns:15,ms:86400000}};
  const priority={red:0,yellow:1,new:2,green:3};
  function dueTime(record){const rule=intervals[record?.rating];if(!rule)return 0;return Number(record.dueAt)||((Number(record.lastReviewed)||0)+rule.ms)}
  function isDue(record,turn,now){if(!intervals[record?.rating])return true;return (Number.isFinite(record.dueTurn)&&turn>=record.dueTurn)||now>=dueTime(record)}
  function chooseCard(cards,records,previousId,{turn=1,now=Date.now(),ahead=false,random=Math.random}={}){
    if(!cards.length)return null;
    let candidates=cards.filter(c=>isDue(records[c.id],turn,now));
    if(!candidates.length){if(!ahead)return null;candidates=cards.slice().sort((a,b)=>(records[a.id]?.dueTurn??0)-(records[b.id]?.dueTurn??0)||dueTime(records[a.id])-dueTime(records[b.id]));}
    else {
      const best=Math.min(...candidates.map(c=>priority[records[c.id]?.rating]??priority.new));
      candidates=candidates.filter(c=>(priority[records[c.id]?.rating]??priority.new)===best);
    }
    // Shuffle eligible cards within the most urgent group and avoid an immediate repeat.
    const alternatives=candidates.filter(c=>c.id!==previousId);
    if(alternatives.length)candidates=alternatives;
    return candidates[Math.min(candidates.length-1,Math.floor(random()*candidates.length))];
  }
  function updateRating(records,id,rating,now=Date.now(),turn=0){
    const rule=intervals[rating];if(!rule)throw new Error('Unknown card rating');
    return {...records,[id]:{rating,reviews:(Number(records[id]?.reviews)||0)+1,lastReviewed:now,dueTurn:turn+rule.turns,dueAt:now+rule.ms}};
  }
  root.EconFlashcards={intervals,dueTime,isDue,chooseCard,updateRating};
})(globalThis);
