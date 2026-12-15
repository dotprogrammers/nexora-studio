import io,json,unittest
from review import chat_payload,reply,MODELS
class ReviewTest(unittest.TestCase):
 def test_only_role_ids(self):
  self.assertIn('Connector Agent',chat_payload({'roles':['connector-agent'],'model':MODELS[0]})[1])
  for extra in [{'prompt':'example'},{'roles':['foreign']},{'roles':[]},{'roles':['sqa-agent','sqa-agent']},{'model':'other'}]:
   with self.assertRaises((KeyError,ValueError)):chat_payload({'roles':['sqa-agent'],'model':MODELS[0],**extra})
 def test_engineering_uses_only_local_guide_names(self):
  base={'roles':['software-architect-agent','sqa-agent'],'model':MODELS[0]}
  prompt=chat_payload({**base,'engineering':True})[1]
  self.assertIn('engineering-event-contracts',prompt)
  self.assertIn('engineering-api-contracts',prompt)
  self.assertNotIn('engineering-',chat_payload(base)[1])
  for extra in ({'engineering':1},{'engineering':'true'},{'engineering':False},{'engineering':True,'blueprint':'private'}):
   with self.assertRaises(ValueError):chat_payload({**base,**extra})
 def fixture(self,owner='s',status='completed',end=True):
  messages=[{'type':'session','sessionId':owner,'clientId':'c'},{'type':'done','sessionId':owner,'inputClientId':'c','data':{'status':status,'result':'Verified example','usage':{'total_tokens':63}}}]
  return io.BytesIO((''.join('data: '+json.dumps(m)+'\n\n' for m in messages)+('event: end\n\n' if end else '')).encode())
 def test_receipt(self):
  self.assertEqual(reply(self.fixture(),'s','c')['tokens'],63)
  for case in [self.fixture('x'),self.fixture(status='failed'),self.fixture(end=False)]:
   with self.assertRaises(ValueError):reply(case,'s','c')
