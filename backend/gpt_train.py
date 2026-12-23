"""Keep Lightning progress readable when stdout is a Windows pipe."""

import sys, runpy

if __name__ == "__main__":
    import pytorch_lightning as pl

    class Monitor(pl.Callback):
        def on_train_batch_end(self, trainer, pl_module, outputs, batch, batch_idx):
            loss = trainer.callback_metrics.get(
                "total_loss_step", trainer.callback_metrics.get("total_loss")
            )
            val = float(loss) if loss is not None else float("nan")
            print(
                f"Epoch {trainer.current_epoch + 1} Step {trainer.global_step} Loss {val:.6f}",
                flush=True,
            )

    original = pl.Trainer.__init__

    def init(self, *args, **kw):
        kw.update(enable_progress_bar=False, enable_model_summary=False)
        kw["callbacks"] = list(kw.get("callbacks") or []) + [Monitor()]
        original(self, *args, **kw)

    pl.Trainer.__init__ = init
    runpy.run_path("GPT_SoVITS/s1_train.py", run_name="__main__")
