// Local, read-only story chatter. A battle-specific key distinguishes trainers
// who also work as shopkeepers in the same area.
export function getNpcConversation(dialogue, zoneId, npc, save) {
  const key = npc.battle_id || npc.npc_id;
  const entry = dialogue?.overworld_conversations?.[zoneId]?.[key];
  if (!entry) return null;

  const flags = save.quests?.story_flags || {};
  const milestone = entry.milestones?.find(({ flag }) => flags[flag] === true);
  const won = npc.battle_id && save.world?.defeated_battles?.includes(npc.battle_id);
  const variant = milestone || (won ? entry.won : null);
  return {
    greeting: variant?.greeting || entry.greeting,
    question: entry.question,
    answer: variant?.answer || entry.answer,
  };
}

export function buildNpcDialog(conversation, speaker, notice, choices, show) {
  if (!conversation) return () => show(speaker, notice, choices);
  const actions = choices?.length ? choices : [{ label: 'ไว้คราวหน้า', onClick: () => {} }];
  const open = () => {
    const text = notice ? `${conversation.greeting}\n\n${notice}` : conversation.greeting;
    show(speaker, text, [
      { label: conversation.question, onClick: () => show(speaker, conversation.answer, [
        { label: 'กลับไปคุย (Space / E)', onClick: open },
      ]) },
      ...actions,
    ]);
  };
  return open;
}
