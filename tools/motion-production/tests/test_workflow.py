import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('workflow', Path(__file__).parents[1]/'skill/scripts/workflow.py')
w = importlib.util.module_from_spec(spec)
spec.loader.exec_module(w)


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.base = Path(self.temp.name)
        self.repo = self.base/'app'
        self.repo.mkdir()
        self.root = self.repo/'motion-graphics'
        self.state = w.init(self.root,self.repo,dict(fps=30,frames=900,width=1080,height=1920))

    def tearDown(self):
        self.temp.cleanup()

    def write(self,path,data):
        p=self.root/path
        p.parent.mkdir(parents=True,exist_ok=True)
        p.write_text(json.dumps(data) if isinstance(data,(dict,list)) else data)
        return p

    def scenes(self):
        return {'scenes':[dict(id='s1',start=0,end=900,feature='verified feature',copy='copy',composition='UI',assets=[],camera='push',animation='spring',transition='none',audio='none')]}

    def discovery(self):
        self.write('docs/DISCOVERY.json',dict(repository=str(self.repo),stack=['React'],routes=['/'],dependencies={'node':'20'}))
        return w.advance(self.root,'discovery')

    def test_no_skipping_dependencies(self):
        with self.assertRaises(w.ValidationError): w.advance(self.root,'render')

    def test_storyboard_coverage(self):
        data=self.scenes(); self.write('docs/storyboard.json',data)
        w.storyboard(self.root,self.state)
        for start,end in [(1,900),(0,899),(0,901),(True,900),(0,0)]:
            data['scenes'][0].update(start=start,end=end)
            self.write('docs/storyboard.json',data)
            with self.assertRaises(w.ValidationError): w.storyboard(self.root,self.state)

    def test_storyboard_overlap_and_duplicate(self):
        data=self.scenes(); a=data['scenes'][0]; a['end']=450
        data['scenes'].append(dict(a,start=450,end=900))
        self.write('docs/storyboard.json',data)
        with self.assertRaises(w.ValidationError): w.storyboard(self.root,self.state)
        data['scenes'][1].update(id='s2',start=449)
        self.write('docs/storyboard.json',data)
        with self.assertRaises(w.ValidationError): w.storyboard(self.root,self.state)

    def test_traversal_and_symlink(self):
        with self.assertRaises(w.ValidationError): w.contained(self.root,'../secret')
        try: (self.root/'escape').symlink_to(self.base,target_is_directory=True)
        except OSError: self.skipTest('Symlinks unavailable')
        with self.assertRaises(w.ValidationError): w.contained(self.root,'escape/secret')

    def test_stale_upstream(self):
        state=self.discovery()
        self.write('docs/DISCOVERY.json',{'changed':True})
        self.assertEqual(w.stale(self.root,state),['docs/DISCOVERY.json'])
        with self.assertRaisesRegex(w.ValidationError,'Stale upstream'): w.advance(self.root,'product')

    def test_bounded_reset_and_downstream_invalidation(self):
        self.discovery()
        state=w.reset(self.root,'discovery','changed brief')
        self.assertTrue(all(v['status']=='pending' for v in state['phases'].values()))
        w.reset(self.root,'discovery','retry once more')
        with self.assertRaisesRegex(w.ValidationError,'exhausted'): w.reset(self.root,'discovery','again')

    def test_lock_excludes_concurrent_writer(self):
        with w.locked(self.root):
            with self.assertRaises(w.ValidationError): self.discovery()
        self.discovery()

    def test_init_preserves_existing_and_rejects_mismatch(self):
        self.discovery()
        state=w.init(self.root,self.repo,self.state['video'])
        self.assertEqual(state['phases']['discovery']['status'],'complete')
        with self.assertRaises(w.ValidationError): w.init(self.root,self.repo,dict(fps=24,frames=900,width=1080,height=1920))

    def qa_fixture(self):
        self.write('docs/storyboard.json',self.scenes())
        self.write('docs/VISUAL_QA_REPORT.md','Reviewed render')
        video=self.write('renders/final-promo-30s.mp4','synthetic test bytes, not a video')
        digest=w.sha(video)
        self.write('renders/technical-report.json',dict(status='pass',video_sha256=digest,decode_success=True,errors=[],metadata={'frames':900}))
        samples=[]
        for f in w.sample_frames(self.scenes()['scenes'],900):
            p=self.write(f'frames/{f}.png','synthetic test image')
            samples.append(dict(frame=f,path=str(p.relative_to(self.root)),sha256=w.sha(p)))
        self.write('frames/manifest.json',dict(video_sha256=digest,frames=samples))
        report=dict(status='pass',video_sha256=digest,inspection_method='vision',inspector='test fixture',inspected_at='2026-01-01T00:00:00Z',inspection_notes='All test frames inspected',inspected_frames=[x['frame'] for x in samples],findings=[])
        self.write('docs/visual-qa.json',report)
        return report

    def test_qa_requires_inspection_and_current_video(self):
        report=self.qa_fixture()
        w.gate(self.root,self.state,'qa')
        for changes in [dict(inspection_method='source'),dict(inspected_frames=[]),dict(video_sha256='old'),dict(findings=[dict(severity='major',status='open')])]:
            self.write('docs/visual-qa.json',dict(report,**changes))
            with self.assertRaises(w.ValidationError): w.gate(self.root,self.state,'qa')

    def test_qa_rejects_changed_sample(self):
        self.qa_fixture()
        self.write('frames/0.png','changed')
        with self.assertRaises(w.ValidationError): w.gate(self.root,self.state,'qa')

    def test_sampling_covers_boundaries_and_cta(self):
        frames=w.sample_frames([dict(start=0,end=450),dict(start=450,end=900)],900)
        self.assertTrue({0,1,449,450,451,899,674}.issubset(frames))
        self.assertTrue(all(0 <= f < 900 for f in frames))


if __name__=='__main__': unittest.main()
