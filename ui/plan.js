// Categories and voices, and books and papers the app already knows: typing one of these titles fills in the rest. [English, 中文]
window.KINDS = { self:['Self-help','自我成长','#f2a600'], motive:['Motivation','励志','#ee7fac'], sales:['Business and sales','商业与销售','#f47230'], ceo:['Leadership','领导力','#c4511a'], money:['Finance','财务','#128a52'], econ:['Economics','经济','#4b7f2a'], ai:['AI and technology','AI 与科技','#257de0'], science:['Science','科学','#0a93b5'], physics:['Physics','物理','#3a4fc4'], maths:['Mathematics','数学','#6a4ce2'], health:['Health','健康','#17a5a0'], faith:['Faith','信仰','#c9a24a'], spirit:['Purpose','人生意义','#8a6a4a'], phil:['Philosophy','哲学','#8f5fc9'], hist:['History','历史','#8d3b2a'], bio:['Biography','传记','#5f7186'], fiction:['Fiction','小说','#b3306f'], poem:['Poetry and art','诗与艺术','#c65bd0'], home:['Love and family','爱与家庭','#e0567c'], zh:['Chinese','中文','#e0453f'], africa:['China–Africa','中非','#00a07f'], ng:['Nigeria','尼日利亚','#0b8a4b'], own:['Other','其他','#7e6ea8'] };
window.BOOKS = [
 { id: "b1", m: 1, kind: "self", title: "Atomic Habits", short: "Atomic Habits", by: "James Clear", pages: 320 },
 { id: "b2", m: 1, kind: "zh", title: "Sherlock Holmes and the Case of the Curly-Haired Company", short: "Sherlock 福尔摩斯", by: "Mandarin Companion, Level 1", pages: 92 },
 { id: "b3", m: 2, kind: "sales", title: "SPIN Selling", short: "SPIN Selling", by: "Neil Rackham", pages: 224 },
 { id: "b4", m: 2, kind: "motive", title: "The Boy Who Harnessed the Wind", short: "Harnessed the Wind", by: "William Kamkwamba and Bryan Mealer", pages: 320 },
 { id: "b5", m: 3, kind: "ai", title: "Co-Existence", short: "Co-Existence", by: "Ethan Mollick", pages: 240 },
 { id: "b6", m: 3, kind: "faith", title: "Mere Christianity", short: "Mere Christianity", by: "C. S. Lewis", pages: 240 },
 { id: "b7", m: 4, kind: "africa", title: "The Next Factory of the World", short: "Next Factory", by: "Irene Yuan Sun", pages: 224 },
 { id: "b8", m: 4, kind: "fiction", title: "My Sister, the Serial Killer", short: "My Sister", by: "Oyinkan Braithwaite", pages: 240 },
 { id: "b9", m: 5, kind: "money", title: "Financial Intelligence (revised edition)", short: "Financial Intelligence", by: "Karen Berman and Joe Knight", pages: 304 },
 { id: "b10", m: 5, kind: "ceo", title: "Alibaba: The House That Jack Ma Built", short: "Alibaba 阿里巴巴", by: "Duncan Clark", pages: 304 },
 { id: "b11", m: 6, kind: "sales", title: "Never Split the Difference", short: "Never Split", by: "Chris Voss and Tahl Raz", pages: 288 },
 { id: "b12", m: 6, kind: "health", title: "Spark", short: "Spark", by: "John Ratey", pages: 300 },
 { id: "b13", m: 7, kind: "econ", title: "The Prosperity Paradox", short: "Prosperity Paradox", by: "Clayton Christensen, Efosa Ojomo and Karen Dillon", pages: 368 },
 { id: "b14", m: 7, kind: "physics", title: "Six Easy Pieces", short: "Six Easy Pieces", by: "Richard Feynman", pages: 150 },
 { id: "b15", m: 8, kind: "ng", title: "Reforming the Unreformable", short: "Reforming", by: "Ngozi Okonjo-Iweala", pages: 216 },
 { id: "b16", m: 8, kind: "spirit", title: "Man’s Search for Meaning", short: "Search for Meaning", by: "Viktor Frankl", pages: 184 },
 { id: "b17", m: 9, kind: "ai", title: "The Pragmatic Programmer (20th anniversary edition)", short: "Pragmatic Programmer", by: "David Thomas and Andrew Hunt", pages: 352 },
 { id: "b18", m: 9, kind: "phil", title: "The Path", short: "The Path", by: "Michael Puett and Christine Gross-Loh", pages: 224 },
 { id: "b19", m: 10, kind: "hist", title: "There Was a Country", short: "There Was a Country", by: "Chinua Achebe", pages: 352 },
 { id: "b20", m: 10, kind: "maths", title: "A Mathematician’s Apology", short: "Mathematician’s Apology", by: "G. H. Hardy", pages: 154, free: ["https://archive.org/download/hardy_annotated/hardy_annotated.epub","https://archive.org/details/hardy_annotated",["Free edition with notes by Alan J. Cain (CC BY-NC-ND)","免费注释版，Alan J. Cain 注（CC BY-NC-ND）"]] },
 { id: "b21", m: 11, kind: "maths", title: "Why Machines Learn (paperback)", short: "Why Machines Learn", by: "Anil Ananthaswamy", pages: 496 },
 { id: "b22", m: 11, kind: "zh", title: "The Third Eye (第三只眼睛)", short: "The Third Eye", by: "Chinese Breeze, Level 3", pages: 90 },
 { id: "b23", m: 12, kind: "home", title: "The Seven Principles for Making Marriage Work", short: "Seven Principles", by: "John Gottman and Nan Silver", pages: 320 },
 { id: "b24", m: 12, kind: "money", title: "The Psychology of Money", short: "Psychology of Money", by: "Morgan Housel", pages: 214 }
];
// file: a free copy the app can fetch · page: a free copy to open in the browser
window.PAPERS = [
 { id: "p1", m: 1, title: "How are habits formed: Modelling habit formation in the real world", by: "Lally and others, 2010", doi: "10.1002/ejsp.674", pages: 12, file: "https://core.ac.uk/download/70653523.pdf", from: "CORE" },
 { id: "p2", m: 2, title: "Teaching personal initiative beats traditional training in boosting small business in West Africa", by: "Campos and others, 2017", doi: "10.1126/science.aan5329", pages: 4, page: "https://openknowledge.worldbank.org/entities/publication/f57d60bc-1e92-528f-be1a-ff833e42548a", from: "World Bank" },
 { id: "p3", m: 3, title: "Experimental evidence on the productivity effects of generative AI", by: "Noy and Zhang, 2023", doi: "10.1126/science.adh2586", pages: 15, file: "https://economics.mit.edu/sites/default/files/inline-files/Noy_Zhang_1_0.pdf", from: "MIT", note: ["Working paper of March 2023","2023 年 3 月的工作论文版"] },
 { id: "p4", m: 4, title: "What kinds of Chinese “geese” are flying to Africa?", by: "Brautigam, Tang and Xia, 2018", doi: "10.1093/jae/ejy013", pages: 23, file: "https://africa.isp.msu.edu/index.php/download_file/view/1645/417", from: "Michigan State University", note: ["SAIS-CARI working paper version","SAIS-CARI 工作论文版"] },
 { id: "p5", m: 5, title: "The Market for “Lemons”", by: "Akerlof, 1970", doi: "10.2307/1879431", pages: 13 },
 { id: "p6", m: 6, title: "First offers as anchors", by: "Galinsky and Mussweiler, 2001", doi: "10.1037/0022-3514.81.4.657", pages: 13 },
 { id: "p7", m: 7, title: "The unreasonable effectiveness of mathematics in the natural sciences", by: "Wigner, 1960", doi: "10.1002/cpa.3160130102", pages: 14 },
 { id: "p8", m: 8, title: "Identifying and spurring high-growth entrepreneurship", by: "McKenzie, 2017", doi: "10.1257/aer.20151404", pages: 30, file: "https://openknowledge.worldbank.org/bitstreams/81d995d9-fcf1-5e92-8e94-282a490843de/download", from: "World Bank", note: ["Working paper of 2015","2015 年的工作论文版"] },
 { id: "p9", m: 9, title: "No Silver Bullet", by: "Brooks, 1987", doi: "10.1109/mc.1987.1663532", pages: 10, file: "https://techreports.cs.unc.edu/papers/86-020.pdf", from: "UNC Chapel Hill", note: ["A scan, so a few words may be read wrongly","扫描版，个别词可能识别错"] },
 { id: "p10", m: 10, title: "Does management matter? Evidence from India", by: "Bloom and others, 2013", doi: "10.1093/qje/qjs044", pages: 51, file: "https://www.nber.org/papers/w16658.pdf", from: "NBER", note: ["Working paper of 2011","2011 年的工作论文版"] },
 { id: "p11", m: 11, title: "Attention Is All You Need", by: "Vaswani and others, 2017", doi: "10.48550/arXiv.1706.03762", pages: 15, file: "https://arxiv.org/pdf/1706.03762", from: "arXiv" },
 { id: "p12", m: 12, title: "Income and emotional well-being: A conflict resolved", by: "Killingsworth, Kahneman and Mellers, 2023", doi: "10.1073/pnas.2208661120", pages: 6, page: "https://pmc.ncbi.nlm.nih.gov/articles/PMC10013834/", from: "PubMed Central" }
];
window.VOICES = [['F1','Sarah',['Woman','女声'],'en'],['F2','Lily',['Woman','女声'],'en'],['F3','Jessica',['Woman','女声'],'en'],['F4','Olivia',['Woman','女声'],'en'],['F5','Emily',['Woman','女声'],'en'],['M1','Alex',['Man','男声'],'en'],['M2','James',['Man','男声'],'en'],['M3','Robert',['Man','男声'],'en'],['M4','Sam',['Man','男声'],'en'],['M5','Daniel',['Man','男声'],'en'],['zh','朝文 Chaowen',['Man','男声'],'zh']];
