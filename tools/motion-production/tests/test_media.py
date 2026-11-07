import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'skill/scripts'))
import media
import scaffold

class MediaTests(unittest.TestCase):
    def setUp(self):
        self.expected = dict(width=1080,height=1920,fps=30,frames=900)
        self.probe = {'streams':[{'codec_type':'video','width':1080,'height':1920,'avg_frame_rate':'30/1','nb_read_frames':'900','codec_name':'h264'}], 'format':{'duration':'30.0','format_name':'mov,mp4,m4a,3gp,3g2,mj2'}}
    def test_valid_and_missing_count(self):
        self.assertEqual(media.inspect_probe(self.probe,self.expected)[1], [])
        del self.probe['streams'][0]['nb_read_frames']
        self.assertTrue(media.inspect_probe(self.probe,self.expected)[1])
    def test_wrong_frames_and_fps(self):
        self.probe['streams'][0].update(nb_read_frames='899',avg_frame_rate='30000/1001')
        errors=media.inspect_probe(self.probe,self.expected)[1]
        self.assertIn('frames mismatch',errors); self.assertIn('fps mismatch',errors)
    def test_bad_container_codec_and_duration(self):
        self.probe['streams'][0]['codec_name']='hevc'
        self.probe['format'].update(duration='29',format_name='matroska')
        self.assertEqual(len(media.inspect_probe(self.probe,self.expected)[1]),3)
    def test_nan_rejected(self):
        self.probe['format']['duration']='nan'
        self.assertIn('duration mismatch',media.inspect_probe(self.probe,self.expected)[1])
    def test_sample_coverage(self):
        samples=media.sample_indices({'scenes':[{'start':0,'end':450},{'start':450,'end':900}]},900)
        for i in (0,1,15,224,449,450,451,458,465,674,885,899): self.assertIn(i,samples)
        self.assertTrue(all(0<=i<900 for i in samples))
    def test_containment(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(ValueError): media.inside(Path(d),'../escape')
    def test_missing_video_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(media.validate(Path(d))['status'],'fail')
    def test_scaffold_pins_and_preserves(self):
        with tempfile.TemporaryDirectory() as d, patch.object(scaffold,'registry_version',return_value='1.2.3'):
            p=scaffold.scaffold(Path(d),'4.0.1')
            package=json.loads((p/'package.json').read_text())
            self.assertEqual(package['dependencies']['remotion'],'4.0.1')
            self.assertTrue((p/'SMOKE_FIXTURE_ONLY.txt').exists())
            with self.assertRaises(ValueError): scaffold.scaffold(Path(d),'4.0.1')
    def test_unpinned_rejected(self):
        with self.assertRaises(ValueError): scaffold.exact('latest')

if __name__=='__main__': unittest.main()
