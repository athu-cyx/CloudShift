"""Rebuild the small English/Hinglish incident assistant with PyTorch 2.6 and scikit-learn 1.8."""
import torch,json,re,itertools
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
torch.manual_seed(25)
torch.set_num_threads(2)
questions={
'why':'why did requests fail|why are we dropping traffic|root cause|what failed|where is the bottleneck|diagnose the outage|system crash reason|kyu fail hua|problem kaha hai|why did the queue form|why expired|what went wrong|why is it slow|cause of errors|what is limiting capacity|why did requests expire',
'fix':'best plan|how can i fix it|optimize|recommend recovery|how to improve|best under budget|suggest a solution|reduce drops|what should i change|fix this|solve karo|kaise theek kare|how many replicas|scale up|best configuration|recommend a cheaper plan|what should i do',
'compare':'compare plans|versus baseline|how much better|before and after|compare performance|how many requests completed|success rate|completion|results|current plan|summary|summarize this incident|kitna difference|what changed|show stats|expired requests|difference in losses',
'cost':'cost|what is the price|compare clouds|aws azure gcp|monthly spend|cheapest cloud|how much will this cost|budget|cloud bill|pricing|kharcha kitna hai|compare provider prices|which provider is cheaper|hourly rate|how much money',
'fault':'what if no fault|without the outage|disable the faults|chaos impact|what if the database recovered|what if cache worked|remove the failure|without fault|fault impact|no outage|without chaos|how much was due to the incident|fault hatao|impact of faults',
'now':'now|at this second|current time|right now|live traffic|current queue|abhi kya hai|show current frame|current load|requests per second|at cursor|how many online|current backlog|traffic now|show rps',
'cache':'cache|explain edge cache|cache hits|disable caching|how does caching work|cache benefit|cached requests|cache kya hai|how much can cache save|remove cache',
'scale':'explain autoscale|how does autoscaling work|scale delay|cold start|auto scaling|what is replica floor|autoscale impact|scaling delay|how fast does it scale|shards kya hai|what are shards',
'help':'hello|hi|hey|help|what can you do|how do i use this|start|guide|what is cloudshift|bhai|how are you|demo|who are you|commands'}
def normalize(s):return re.sub(r'[^a-z0-9]+',' ',s.lower()).strip()
docs=[(normalize(d),k) for k,s in questions.items() for d in s.split('|')]
v=TfidfVectorizer(token_pattern=r'(?u)\b\w+\b',lowercase=False,sublinear_tf=True)
x=v.fit_transform([d for d,k in docs])
m=LogisticRegression(C=16).fit(x,[k for d,k in docs])
sentences={
'why':'Baseline pressure began at @first . @limit . The first expiry was @expiry .',
'fix':'Under @budget the search selected @rep replicas , @sh shards and @policy . Completion reaches @best at @bill per month .',
'poor':'No configuration fits @budget . Raise the ceiling or change the workload .',
'compare':'Completion goes from @base to @rate . Expiries change from @old to @loss with @pending requests still queued .',
'cost':'The candidate costs @cost per modelled month . For compute alone @vendor has the lowest entered estimate at @price .',
'fault':'Removing the injected faults changes baseline expiries from @old to @clean . Demand stays fixed .',
'now':'At @time demand is @load requests per second . The candidate has @online live replicas and @queue queued requests .',
'cache':'The candidate serves @hits requests at the edge . With caching disabled the same plan completes @uncached . Only cache public reads .',
'scale':'Autoscaling waits ten seconds before adding capacity . Replicas handle compute and shards increase storage throughput . Your floor is @floor replicas .',
'help':'Ask about the bottleneck , recovery , cloud costs or the current second . I can compare plans and test a numeric budget .',
'storage':'Storage is limiting throughput . Try adding a shard before buying more compute .',
'compute':'Compute is limiting throughput . Check replica failures and scaling delay .',
'clear':'No backlog formed during this replay . Try a second overlapping fault .',
'over':'The candidate exceeds the current ceiling by @diff .',
'under':'The remaining budget is @diff .'}
# Conditional word-level GRU. Repeated semantic inputs keep long responses on topic.
words=sorted(set(' '.join(sentences.values()).split()))+['<start>','<end>']
tags=list(sentences)
seqs=[[words.index(w) for w in ('<start> '+s+' <end>').split()] for s in sentences.values()]
data=torch.nn.utils.rnn.pad_sequence([torch.tensor(x) for x in seqs],batch_first=True,padding_value=-1)
emb=torch.nn.Embedding(len(words),16);net=torch.nn.GRU(16+len(tags),36,batch_first=True);out=torch.nn.Linear(36,len(words))
params=list(itertools.chain(emb.parameters(),net.parameters(),out.parameters()))
opt=torch.optim.Adam(params,lr=.028)
for step in range(301):
 z=emb(data[:,:-1].clamp(min=0))
 z=torch.cat([z,torch.eye(len(tags))[:,None,:].expand(-1,z.size(1),-1)],-1)
 scores=out(net(z)[0])
 loss=torch.nn.functional.cross_entropy(scores.flatten(0,1),data[:,1:].flatten(),ignore_index=-1)
 opt.zero_grad();loss.backward();opt.step()
 if loss.item()<.001:break
def arr(a):return a.round(5).tolist()
obj=dict(vocab=v.vocabulary_,idf=arr(v.idf_),classes=list(m.classes_),coef=arr(m.coef_),bias=arr(m.intercept_),words=words,tags=tags,weights=[arr(p.detach().numpy()) for p in params])
open('weights.js','w').write('export default '+json.dumps(obj,separators=(',',':'))+';\n')
print(len(docs),loss.item(),sum(p.numel() for p in params))
