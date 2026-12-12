/* IELTS Writing Lab — "which sentence is the higher band?" pairs.
 * Each pair isolates ONE skill so the explanation is unambiguous.
 */
const QUIZ_BANK = [
  // ── Task 1: paraphrasing the prompt ──
  { focus: 'Task 1 · introduction',
    better: 'The bar chart compares how much rice five countries sold abroad in 2010 and 2020.',
    worse: 'The bar chart shows the amount of rice exported by five countries in 2010 and 2020.',
    why: 'The other one copies the prompt almost word for word. Copied words earn no credit, so that introduction shows the examiner no vocabulary at all.' },
  { focus: 'Task 1 · introduction',
    better: 'The line graph illustrates changes in household internet access in four countries over a twenty-year period.',
    worse: 'According to the line graph, we can see the percentage of households with internet access in four countries from 2000 to 2020.',
    why: '"According to the graph, we can see" is filler. The chart is the task, not a source you cite — just say what it shows.' },

  // ── Task 1: overview ──
  { focus: 'Task 1 · overview',
    better: 'Overall, exports rose in three of the five countries, with Vietnam showing the sharpest growth.',
    worse: 'Overall, India exported 68 million tonnes in 2010 and 95 million tonnes in 2020, while Thailand exported 52 and then 41.',
    why: 'An overview is the big picture, not a list of figures. Numbers belong in the body paragraphs.' },
  { focus: 'Task 1 · overview',
    better: 'Overall, the proportion of car journeys fell steadily, whereas cycling became far more common.',
    worse: 'Overall, the chart has a lot of interesting information about transport in the city.',
    why: 'The other one names no trend at all. An overview has to state the biggest change.' },

  // ── Task 1: describing data ──
  { focus: 'Task 1 · describing data',
    better: 'The figure for Brazil climbed steadily from 15% in 2000 to 64% in 2020.',
    worse: 'Brazil went up a lot from 15% to 64%.',
    why: '"went up a lot" is spoken English and gives no dates. "climbed steadily … in 2000 … in 2020" is both formal and complete.' },
  { focus: 'Task 1 · describing data',
    better: 'There was a marked decline in bus use, from 31% to 9% over the same period.',
    worse: 'Bus use was 31% and after that bus use was 9% and this is a decline of bus use.',
    why: 'The other repeats "bus use" three times. Turning it into a noun phrase ("a marked decline") is shorter and shows more range.' },
  { focus: 'Task 1 · comparing',
    better: 'Germany recorded the highest figure throughout, at roughly twice the level of India.',
    worse: 'Germany was the highest. India was the lowest. Japan was in the middle.',
    why: 'Three separate statements are not a comparison. A higher band links the figures to each other ("roughly twice the level of").' },

  // ── Task 2: position ──
  { focus: 'Task 2 · introduction',
    better: 'While free university education would widen access, I believe the cost to taxpayers makes it impractical.',
    worse: 'This essay will discuss both sides of this issue and then give my opinion at the end.',
    why: 'The other promises to discuss without saying anything. The examiner needs your position in the introduction itself.' },
  { focus: 'Task 2 · introduction',
    better: 'Opinions differ over whether children should start a foreign language in primary or secondary school.',
    worse: 'Some people think that children should start learning a foreign language at primary school, while others believe it is better to begin in secondary school.',
    why: 'The other copies the question. The better one says the same thing differently ("Opinions differ over whether…").' },

  // ── Task 2: paragraph development ──
  { focus: 'Task 2 · developing an idea',
    better: 'Longer sentences require more processing, which is why public information leaflets keep them under twenty words.',
    worse: 'Longer sentences are bad. This is a very important point that everyone should think about.',
    why: 'The other just asserts and stops. The better one explains WHY and gives a concrete case — that is what developing an idea means.' },
  { focus: 'Task 2 · examples',
    better: 'In Vietnam, for instance, many rural students abandon school after grade nine because the nearest high school is thirty kilometres away.',
    worse: 'For example, in my country there are many examples of this problem happening to students.',
    why: 'An example has to be specific. "there are many examples" is not an example.' },

  // ── Linking ──
  { focus: 'Linking words',
    better: 'Car ownership rose sharply; bus use, by contrast, halved.',
    worse: 'Car ownership rose sharply. In addition, bus use halved.',
    why: 'The two halves contrast, so the linker must signal contrast. "In addition" tells the reader the wrong relationship.' },
  { focus: 'Linking words',
    better: 'Firstly, remote work saves commuting time. It also reduces office costs for employers.',
    worse: 'Firstly, remote work saves commuting time. Secondly, moreover, in addition, it reduces office costs.',
    why: 'Stacking linkers loses marks rather than gaining them. One linker in the right place is enough.' },

  // ── Grammar range ──
  { focus: 'Grammar · complex sentences',
    better: 'Although the government raised fuel taxes, congestion continued to worsen.',
    worse: 'The government raised fuel taxes. Congestion continued to worsen.',
    why: 'Two simple sentences cannot show concession. An "Although…" clause proves you control complex structures.' },
  { focus: 'Grammar · passive voice',
    better: 'The beans are then roasted at 350°C before the shells are removed.',
    worse: 'Then they roast the beans at 350°C and after that they remove the shells.',
    why: 'Processes are described in the passive. "they" refers to nobody, and it makes the sentence informal.' },
  { focus: 'Grammar · tense',
    better: 'Between 1990 and 2020 the population of the city doubled.',
    worse: 'Between 1990 and 2020 the population of the city has doubled.',
    why: 'The period ended in the past, so it takes the past simple, not the present perfect.' },

  // ── Lexical resource ──
  { focus: 'Vocabulary · precision',
    better: 'The policy had a negligible effect on traffic levels.',
    worse: 'The policy had a very very small effect on traffic levels.',
    why: '"very very small" is learner English. One precise word ("negligible") is worth more than two intensifiers.' },
  { focus: 'Vocabulary · register',
    better: 'A significant number of respondents cited cost as their main concern.',
    worse: 'Lots of people said that money was the big thing they worried about.',
    why: '"lots of" and "the big thing" are conversational. Writing is marked on academic register.' },
  { focus: 'Vocabulary · collocation',
    better: 'The government should impose stricter penalties on polluters.',
    worse: 'The government should make stronger punishments to polluters.',
    why: '"impose penalties" is a real collocation; "make punishments to" is not. Band 7 and above depends on getting collocation right.' },
  { focus: 'Vocabulary · repetition',
    better: 'Air pollution harms health, and this damage is most severe among the elderly.',
    worse: 'Air pollution is bad for health, and air pollution is especially bad for old people health.',
    why: '"air pollution" and "bad" repeat throughout. Replacing them with "this damage" and "severe" reads far better.' },

  // ── Task response ──
  { focus: 'Task response',
    better: 'Free tuition would mainly benefit students from low-income families, who are currently priced out of higher education.',
    worse: 'Education is very important for every country in the world and has been since ancient times.',
    why: 'The other talks about education in general and never answers the question about fees. Drifting off task is the costliest mistake there is.' },
  { focus: 'Conclusion',
    better: 'In conclusion, although free tuition would widen access, the burden on public finances makes targeted scholarships the wiser choice.',
    worse: 'In conclusion, this is a complicated issue and there are many things to consider on both sides.',
    why: 'A conclusion must restate your position. The other dodges it, so the examiner never learns what you think.' },
  { focus: 'Conclusion',
    better: 'To sum up, congestion stems largely from poor public transport, and sustained investment in rail is the most effective remedy.',
    worse: 'To sum up, I think we should also consider that electric cars may solve this problem in the future.',
    why: 'A conclusion introduces no new ideas. "electric cars" never appeared in the body.' },

  // ── Coherence ──
  { focus: 'Coherence',
    better: 'Three of the five countries saw growth. India led the way, rising by 27 million tonnes.',
    worse: 'India rose by 27 million tonnes. Three of the five countries saw growth.',
    why: 'The general point comes first, then the detail. Reversed, the reader has no frame for the figure.' },
];
