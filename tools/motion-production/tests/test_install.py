import importlib.util
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('installer',Path(__file__).resolve().parents[1]/'install.py')
installer=importlib.util.module_from_spec(spec);spec.loader.exec_module(installer)

class InstallTests(unittest.TestCase):
    def test_preserves_config_and_conflicts(self):
        source=Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as temp:
            home=Path(temp); codex=home/'custom-codex';codex.mkdir()
            config=codex/'config.toml';config.write_text('model = "existing"\n')
            pairs=installer.plan(source,home,codex)
            self.assertEqual(config.read_text(),'model = "existing"\n')
            self.assertTrue(any(str(dst).startswith(str(codex/'agents')) for _,dst in pairs))
            dst=home/'.agents/skills/produce-motion-video/SKILL.md';dst.parent.mkdir(parents=True);dst.write_text('user-owned')
            with self.assertRaisesRegex(ValueError,'Existing file differs'):
                installer.plan(source,home,codex)
            self.assertEqual(dst.read_text(),'user-owned')

    def test_refuses_symlink_destination(self):
        source=Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as temp:
            home=Path(temp); other=home/'other';other.mkdir();(home/'.agents').symlink_to(other,target_is_directory=True)
            with self.assertRaisesRegex(ValueError,'symlink'):
                installer.plan(source,home,home/'.codex')

if __name__=='__main__':unittest.main()
