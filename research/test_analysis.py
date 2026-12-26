from analysis import *
import unittest

class Checks(unittest.TestCase):
    def test_hand(self):
        r=metrics([{'P':11,'y':10},{'P':7,'y':10}],'P')
        self.assertEqual(r,dict(mae=2,med=2,rmse=math.sqrt(5),bias=-1))
        self.assertEqual(pct(3,4),75)
    def test_quantiles(self):
        self.assertEqual(q(range(11),.9),9)
        self.assertEqual(interval(4,{None:(-2,5)},'sparse'),(0,6))
        self.assertIsNone(interval(1,{},None))
    def test_inference(self):
        self.assertEqual(signed([1,2,3,4,5]),.0625)
        self.assertEqual(signed([0,1,-1]),1)
        self.assertIsNone(signed([0]))
        self.assertEqual(bootstrap([3,3]),(3,3))
        rows=[dict(id=i,y=5,P=5,B0=6,B1=6,B2=7,B3=8) for i in range(5)]
        self.assertEqual(compare(rows,0)[0]['holm'],.25)
        self.assertEqual(compare(rows,0)[0]['HL'],-1)
    def test_denominators(self):
        a=dict(id='a',y=5,P=6,B0=6,B1=6,B2=7,B3=8,noAge=9,noMedian=9,gap=0,age=2,accuracy=4,selected=1,k=1,status='eta',route='r',device='d',state='visible')
        b=dict(a,P=None,B0=10)
        result=score(dict(id='toy',kind='synthetic',calibration=[a],test=[a,b],stops=[]))
        r=result['records']
        self.assertEqual((r[0]['mae'],r[0]['all_mae'],r[4]['availability'],r[4]['coverage']),(1,3,50,100))

if __name__=='__main__':unittest.main()
