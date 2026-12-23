# 本机 V5 原版控件和调用清单

静态提取，包含隐藏控件及条件表达式。实际开放范围及测试见 AUDIT.md。

## webui.py

行 | 控件或调用 | 参数
---|---|---
104 | set_default | ``
145 | fix_gpu_number | `input`
154 | fix_gpu_numbers | `inputs`
167 | check_pretrained_is_exist | `version`
212 | kill_proc_tree | `pid, including_parent=True`
235 | kill_process | `pid, process_name=''`
245 | process_info | `process_name='', indicator=''`
271 | change_label | `path_list`
302 | change_uvr5 | ``
332 | change_tts_inference | `bert_path, cnhubert_base_path, gpu_number, gpt_path, sovits_path, batched_infer_enabled`
372 | open_asr | `asr_inp_dir, asr_opt_dir, asr_model, asr_model_size, asr_lang, asr_precision`
418 | close_asr | ``
433 | open_denoise | `denoise_inp_dir, denoise_opt_dir`
474 | close_denoise | ``
490 | open1Ba | `version, batch_size, total_epoch, exp_name, text_low_lr_rate, if_save_latest, if_save_every_weights, save_every_epoch, gpu_numbers1Ba, pretrained_s2G, pretrained_s2D, if_grad_ckpt, lora_rank`
575 | close1Ba | ``
591 | open1Bb | `batch_size, total_epoch, exp_name, if_dpo, if_save_latest, if_save_every_weights, save_every_epoch, gpu_numbers, pretrained_s1`
667 | close1Bb | ``
683 | open_slice | `inp, opt_root, threshold, min_length, min_interval, hop_size, max_sil_kept, _max, alpha, n_parts`
761 | close_slice | ``
781 | open1a | `inp_text, inp_wav_dir, exp_name, gpu_numbers, bert_pretrained_dir`
850 | close1a | ``
871 | open1b | `version, inp_text, inp_wav_dir, exp_name, gpu_numbers, ssl_pretrained_dir`
941 | close1b | ``
961 | open1c | `version, inp_text, inp_wav_dir, exp_name, gpu_numbers, pretrained_s2G_path`
1027 | close1c | ``
1047 | open1abc | `version, inp_text, inp_wav_dir, exp_name, gpu_numbers1a, gpu_numbers1Ba, gpu_numbers1c, bert_pretrained_dir, ssl_pretrained_dir, pretrained_s2G_path`
1249 | close1abc | ``
1265 | switch_version | `version_`
1272 | gr.Warning | `(i18n('未下载模型') + ': ' + version.upper())`
1302 | sync | `text`
1306 | gr.Blocks | `(title='GPT-SoVITS WebUI', analytics_enabled=False, js=js, css=css)`
1307 | gr.HTML | `(top_html.format(i18n('本软件以MIT协议开源, 作者不对软件具备任何控制力, 使用软件者、传播软件导出的声音者自负全责.') + i18n('如不认可该条款, 则不能使用或引用软件包内任何代码和文件. 详见根目录LICENSE.')), elem_classes='markdown')`
1315 | gr.Tabs | `()`
1316 | gr.TabItem | `('0-' + i18n('前置数据集获取工具'))`
1317 | gr.Accordion | `(label='0a-' + i18n('UVR5人声伴奏分离&去混响去延迟工具'))`
1318 | gr.Row | `()`
1319 | gr.Column | `(scale=3)`
1320 | gr.Row | `()`
1321 | gr.Textbox | `(label=process_info(process_name_uvr5, 'info'))`
1322 | gr.Button | `(value=process_info(process_name_uvr5, 'open'), variant='primary', visible=True)`
1325 | gr.Button | `(value=process_info(process_name_uvr5, 'close'), variant='primary', visible=False)`
1329 | gr.Accordion | `(label='0b-' + i18n('语音切分工具'))`
1330 | gr.Row | `()`
1331 | gr.Column | `(scale=3)`
1332 | gr.Row | `()`
1333 | gr.Textbox | `(label=i18n('音频自动切分输入路径，可文件可文件夹'), value='')`
1334 | gr.Textbox | `(label=i18n('切分后的子音频的输出根目录'), value='output/slicer_opt')`
1337 | gr.Row | `()`
1338 | gr.Textbox | `(label=i18n('threshold:音量小于这个值视作静音的备选切割点'), value='-34')`
1341 | gr.Textbox | `(label=i18n('min_length:每段最小多长，如果第一段太短一直和后面段连起来直到超过这个值'), value='4000')`
1345 | gr.Textbox | `(label=i18n('min_interval:最短切割间隔'), value='300')`
1346 | gr.Textbox | `(label=i18n('hop_size:怎么算音量曲线，越小精度越大计算量越高（不是精度越大效果越好）'), value='10')`
1350 | gr.Textbox | `(label=i18n('max_sil_kept:切完后静音最多留多长'), value='500')`
1351 | gr.Row | `()`
1352 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('max:归一化后最大值多少'), value=0.9, interactive=True)`
1360 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('alpha_mix:混多少比例归一化后音频进来'), value=0.25, interactive=True)`
1368 | gr.Row | `()`
1369 | gr.Slider | `(minimum=1, maximum=n_cpu, step=1, label=i18n('切割使用的进程数'), value=4, interactive=True)`
1377 | gr.Textbox | `(label=process_info(process_name_slice, 'info'))`
1378 | gr.Button | `(value=process_info(process_name_slice, 'open'), variant='primary', visible=True)`
1381 | gr.Button | `(value=process_info(process_name_slice, 'close'), variant='primary', visible=False)`
1386 | gr.Row | `(visible=False)`
1387 | gr.Column | `(scale=3)`
1388 | gr.Row | `()`
1389 | gr.Textbox | `(label=i18n('输入文件夹路径'), value='')`
1390 | gr.Textbox | `(label=i18n('输出文件夹路径'), value='output/denoise_opt')`
1391 | gr.Row | `()`
1392 | gr.Textbox | `(label=process_info(process_name_denoise, 'info'))`
1393 | gr.Button | `(value=process_info(process_name_denoise, 'open'), variant='primary', visible=True)`
1396 | gr.Button | `(value=process_info(process_name_denoise, 'close'), variant='primary', visible=False)`
1400 | gr.Accordion | `(label='0c-' + i18n('语音识别工具'))`
1401 | gr.Row | `()`
1402 | gr.Column | `(scale=3)`
1403 | gr.Row | `()`
1404 | gr.Textbox | `(label=i18n('输入文件夹路径'), value='D:\\GPT-SoVITS\\raw\\xxx', interactive=True)`
1407 | gr.Textbox | `(label=i18n('输出文件夹路径'), value='output/asr_opt', interactive=True)`
1410 | gr.Row | `()`
1411 | gr.Dropdown | `(label=i18n('ASR 模型'), choices=list(asr_dict.keys()), interactive=True, value='达摩 ASR (中文)')`
1417 | gr.Dropdown | `(label=i18n('ASR 模型尺寸'), choices=['large'], interactive=True, value='large')`
1420 | gr.Dropdown | `(label=i18n('ASR 语言设置'), choices=['zh', 'yue'], interactive=True, value='zh')`
1423 | gr.Dropdown | `(label=i18n('数据类型精度'), choices=['float32'], interactive=True, value='float32')`
1426 | gr.Row | `()`
1427 | gr.Textbox | `(label=process_info(process_name_asr, 'info'))`
1428 | gr.Button | `(value=process_info(process_name_asr, 'open'), variant='primary', visible=True)`
1431 | gr.Button | `(value=process_info(process_name_asr, 'close'), variant='primary', visible=False)`
1435 | change_lang_choices | `key`
1438 | change_size_choices | `key`
1441 | change_precision_choices | `key`
1453 | asr_model.change | `(change_lang_choices, [asr_model], [asr_lang])`
1454 | asr_model.change | `(change_size_choices, [asr_model], [asr_size])`
1455 | asr_model.change | `(change_precision_choices, [asr_model], [asr_precision])`
1457 | gr.Accordion | `(label='0d-' + i18n('语音文本校对标注工具'))`
1458 | gr.Row | `()`
1459 | gr.Column | `(scale=3)`
1460 | gr.Row | `()`
1461 | gr.Textbox | `(label=i18n('标注文件路径 (含文件后缀 *.list)'), value='D:\\RVC1006\\GPT-SoVITS\\raw\\xxx.list', interactive=True)`
1466 | gr.Textbox | `(label=process_info(process_name_subfix, 'info'))`
1467 | gr.Button | `(value=process_info(process_name_subfix, 'open'), variant='primary', visible=True)`
1470 | gr.Button | `(value=process_info(process_name_subfix, 'close'), variant='primary', visible=False)`
1474 | open_label.click | `(change_label, [path_list], [label_info, open_label, close_label])`
1475 | close_label.click | `(change_label, [path_list], [label_info, open_label, close_label])`
1476 | open_uvr5.click | `(change_uvr5, [], [uvr5_info, open_uvr5, close_uvr5])`
1477 | close_uvr5.click | `(change_uvr5, [], [uvr5_info, open_uvr5, close_uvr5])`
1479 | gr.TabItem | `(i18n('1-GPT-SoVITS-TTS'))`
1480 | gr.Accordion | `(i18n('微调模型信息'))`
1481 | gr.Row | `()`
1482 | gr.Row | `(equal_height=True)`
1483 | gr.Textbox | `(label=i18n('*实验/模型名'), value='xxx', interactive=True, scale=3)`
1489 | gr.Textbox | `(label=i18n('显卡信息'), value=gpu_info, visible=True, interactive=False, scale=5)`
1496 | gr.Radio | `(label=i18n('训练模型的版本'), value=version, choices=['v2', 'v2Pro', 'v2ProPlus', 'v4'], scale=5)`
1502 | gr.Accordion | `(label=i18n('预训练模型路径'), open=False)`
1503 | gr.Row | `()`
1504 | gr.Row | `(equal_height=True)`
1505 | gr.Textbox | `(label=i18n('预训练GPT模型路径'), value=pretrained_gpt_name[version], interactive=True, lines=1, max_lines=1, scale=3)`
1513 | gr.Textbox | `(label=i18n('预训练SoVITS-G模型路径'), value=pretrained_sovits_name[version], interactive=True, lines=1, max_lines=1, scale=5)`
1521 | gr.Textbox | `(label=i18n('预训练SoVITS-D模型路径'), value=pretrained_sovits_name[version].replace('s2G', 's2D') if version not in v3v4set else '', visible=version not in v3v4set, interactive=True, lines=1, max_lines=1, scale=5)`
1531 | gr.TabItem | `('1A-' + i18n('训练集格式化工具'))`
1532 | gr.Accordion | `(label=i18n('输出logs/实验名目录下应有23456开头的文件和文件夹'))`
1533 | gr.Row | `()`
1534 | gr.Row | `()`
1535 | gr.Textbox | `(label=i18n('*文本标注文件'), value='D:\\RVC1006\\GPT-SoVITS\\raw\\xxx.list', interactive=True, scale=10)`
1541 | gr.Row | `()`
1542 | gr.Textbox | `(label=i18n('*训练集音频文件目录'), interactive=True, placeholder=i18n('填切割后音频所在目录！读取的音频文件完整路径=该目录-拼接-list文件里波形对应的文件名（不是全路径）。如果留空则使用.list文件里的绝对全路径。'), scale=10)`
1552 | gr.Accordion | `(label='1Aa-' + process_name_1a)`
1553 | gr.Row | `()`
1554 | gr.Row | `()`
1555 | gr.Textbox | `(label=i18n('GPU卡号以-分割，每个卡号一个进程'), value='%s-%s' % (gpus, gpus), interactive=True)`
1560 | gr.Row | `()`
1561 | gr.Textbox | `(label=i18n('预训练中文BERT模型路径'), value='GPT_SoVITS/pretrained_models/chinese-roberta-wwm-ext-large', interactive=False, lines=2)`
1567 | gr.Row | `()`
1568 | gr.Button | `(value=process_info(process_name_1a, 'open'), variant='primary', visible=True)`
1571 | gr.Button | `(value=process_info(process_name_1a, 'close'), variant='primary', visible=False)`
1574 | gr.Row | `()`
1575 | gr.Textbox | `(label=process_info(process_name_1a, 'info'))`
1577 | gr.Accordion | `(label='1Ab-' + process_name_1b)`
1578 | gr.Row | `()`
1579 | gr.Row | `()`
1580 | gr.Textbox | `(label=i18n('GPU卡号以-分割，每个卡号一个进程'), value='%s-%s' % (gpus, gpus), interactive=True)`
1585 | gr.Row | `()`
1586 | gr.Textbox | `(label=i18n('预训练SSL模型路径'), value='GPT_SoVITS/pretrained_models/chinese-hubert-base', interactive=False, lines=2)`
1592 | gr.Row | `()`
1593 | gr.Button | `(value=process_info(process_name_1b, 'open'), variant='primary', visible=True)`
1596 | gr.Button | `(value=process_info(process_name_1b, 'close'), variant='primary', visible=False)`
1599 | gr.Row | `()`
1600 | gr.Textbox | `(label=process_info(process_name_1b, 'info'))`
1602 | gr.Accordion | `(label='1Ac-' + process_name_1c)`
1603 | gr.Row | `()`
1604 | gr.Row | `()`
1605 | gr.Textbox | `(label=i18n('GPU卡号以-分割，每个卡号一个进程'), value='%s-%s' % (gpus, gpus), interactive=True)`
1610 | gr.Row | `()`
1611 | gr.Textbox | `(label=i18n('预训练SoVITS-G模型路径'), value=pretrained_sovits_name[version], interactive=False, lines=2)`
1617 | gr.Row | `()`
1618 | gr.Button | `(value=process_info(process_name_1c, 'open'), variant='primary', visible=True)`
1621 | gr.Button | `(value=process_info(process_name_1c, 'close'), variant='primary', visible=False)`
1624 | gr.Row | `()`
1625 | gr.Textbox | `(label=process_info(process_name_1c, 'info'))`
1627 | gr.Accordion | `(label='1Aabc-' + process_name_1abc)`
1628 | gr.Row | `()`
1629 | gr.Row | `()`
1630 | gr.Button | `(value=process_info(process_name_1abc, 'open'), variant='primary', visible=True)`
1633 | gr.Button | `(value=process_info(process_name_1abc, 'close'), variant='primary', visible=False)`
1636 | gr.Row | `()`
1637 | gr.Textbox | `(label=process_info(process_name_1abc, 'info'))`
1639 | pretrained_s2G.change | `(sync, [pretrained_s2G], [pretrained_s2G_])`
1640 | open_asr_button.click | `(open_asr, [asr_inp_dir, asr_opt_dir, asr_model, asr_size, asr_lang, asr_precision], [asr_info, open_asr_button, close_asr_button, path_list, inp_text, inp_wav_dir])`
1645 | close_asr_button.click | `(close_asr, [], [asr_info, open_asr_button, close_asr_button])`
1646 | open_slicer_button.click | `(open_slice, [slice_inp_path, slice_opt_root, threshold, min_length, min_interval, hop_size, max_sil_kept, _max, alpha, n_process], [slicer_info, open_slicer_button, close_slicer_button, asr_inp_dir, denoise_input_dir, inp_wav_dir])`
1662 | close_slicer_button.click | `(close_slice, [], [slicer_info, open_slicer_button, close_slicer_button])`
1663 | open_denoise_button.click | `(open_denoise, [denoise_input_dir, denoise_output_dir], [denoise_info, open_denoise_button, close_denoise_button, asr_inp_dir, inp_wav_dir])`
1668 | close_denoise_button.click | `(close_denoise, [], [denoise_info, open_denoise_button, close_denoise_button])`
1670 | button1a_open.click | `(open1a, [inp_text, inp_wav_dir, exp_name, gpu_numbers1a, bert_pretrained_dir], [info1a, button1a_open, button1a_close])`
1675 | button1a_close.click | `(close1a, [], [info1a, button1a_open, button1a_close])`
1676 | button1b_open.click | `(open1b, [version_checkbox, inp_text, inp_wav_dir, exp_name, gpu_numbers1Ba, cnhubert_base_dir], [info1b, button1b_open, button1b_close])`
1681 | button1b_close.click | `(close1b, [], [info1b, button1b_open, button1b_close])`
1682 | button1c_open.click | `(open1c, [version_checkbox, inp_text, inp_wav_dir, exp_name, gpu_numbers1c, pretrained_s2G], [info1c, button1c_open, button1c_close])`
1687 | button1c_close.click | `(close1c, [], [info1c, button1c_open, button1c_close])`
1688 | button1abc_open.click | `(open1abc, [version_checkbox, inp_text, inp_wav_dir, exp_name, gpu_numbers1a, gpu_numbers1Ba, gpu_numbers1c, bert_pretrained_dir, cnhubert_base_dir, pretrained_s2G], [info1abc, button1abc_open, button1abc_close])`
1704 | button1abc_close.click | `(close1abc, [], [info1abc, button1abc_open, button1abc_close])`
1706 | gr.TabItem | `('1B-' + i18n('微调训练'))`
1707 | gr.Accordion | `(label='1Ba-' + i18n('SoVITS 训练: 模型权重文件在 SoVITS_weights/'))`
1708 | gr.Row | `()`
1709 | gr.Column | `()`
1710 | gr.Row | `()`
1711 | gr.Slider | `(minimum=1, maximum=default_max_batch_size, step=1, label=i18n('每张显卡的batch_size'), value=default_batch_size, interactive=True)`
1719 | gr.Slider | `(minimum=1, maximum=max_sovits_epoch, step=1, label=i18n('总训练轮数total_epoch，不建议太高'), value=default_sovits_epoch, interactive=True)`
1727 | gr.Row | `()`
1728 | gr.Slider | `(minimum=0.2, maximum=0.6, step=0.05, label=i18n('文本模块学习率权重'), value=0.4, visible=True if version not in v3v4set else False)`
1736 | gr.Radio | `(label=i18n('LoRA秩'), value='32', choices=['16', '32', '64', '128'], visible=True if version in v3v4set else False)`
1742 | gr.Slider | `(minimum=1, maximum=max_sovits_save_every_epoch, step=1, label=i18n('保存频率save_every_epoch'), value=default_sovits_save_every_epoch, interactive=True)`
1750 | gr.Column | `()`
1751 | gr.Column | `()`
1752 | gr.Checkbox | `(label=i18n('是否仅保存最新的权重文件以节省硬盘空间'), value=True, interactive=True, show_label=True)`
1758 | gr.Checkbox | `(label=i18n('是否在每次保存时间点将最终小模型保存至weights文件夹'), value=True, interactive=True, show_label=True)`
1764 | gr.Checkbox | `(label='v3是否开启梯度检查点节省显存占用', value=False, interactive=True if version in v3v4set else False, show_label=True, visible=False)`
1771 | gr.Row | `()`
1772 | gr.Textbox | `(label=i18n('GPU卡号以-分割，每个卡号一个进程'), value='%s' % gpus, interactive=True)`
1777 | gr.Row | `()`
1778 | gr.Row | `()`
1779 | gr.Button | `(value=process_info(process_name_sovits, 'open'), variant='primary', visible=True)`
1782 | gr.Button | `(value=process_info(process_name_sovits, 'close'), variant='primary', visible=False)`
1785 | gr.Row | `()`
1786 | gr.Textbox | `(label=process_info(process_name_sovits, 'info'))`
1787 | gr.Accordion | `(label='1Bb-' + i18n('GPT 训练: 模型权重文件在 GPT_weights/'))`
1788 | gr.Row | `()`
1789 | gr.Column | `()`
1790 | gr.Row | `()`
1791 | gr.Slider | `(minimum=1, maximum=40, step=1, label=i18n('每张显卡的batch_size'), value=default_batch_size_s1, interactive=True)`
1799 | gr.Slider | `(minimum=2, maximum=50, step=1, label=i18n('总训练轮数total_epoch'), value=15, interactive=True)`
1807 | gr.Row | `()`
1808 | gr.Slider | `(minimum=1, maximum=50, step=1, label=i18n('保存频率save_every_epoch'), value=5, interactive=True)`
1816 | gr.Checkbox | `(label=i18n('是否开启DPO训练选项(实验性)'), value=False, interactive=True, show_label=True)`
1822 | gr.Column | `()`
1823 | gr.Column | `()`
1824 | gr.Checkbox | `(label=i18n('是否仅保存最新的权重文件以节省硬盘空间'), value=True, interactive=True, show_label=True)`
1830 | gr.Checkbox | `(label=i18n('是否在每次保存时间点将最终小模型保存至weights文件夹'), value=True, interactive=True, show_label=True)`
1836 | gr.Row | `()`
1837 | gr.Textbox | `(label=i18n('GPU卡号以-分割，每个卡号一个进程'), value='%s' % gpus, interactive=True)`
1842 | gr.Row | `()`
1843 | gr.Row | `()`
1844 | gr.Button | `(value=process_info(process_name_gpt, 'open'), variant='primary', visible=True)`
1847 | gr.Button | `(value=process_info(process_name_gpt, 'close'), variant='primary', visible=False)`
1850 | gr.Row | `()`
1851 | gr.Textbox | `(label=process_info(process_name_gpt, 'info'))`
1853 | button1Ba_close.click | `(close1Ba, [], [info1Ba, button1Ba_open, button1Ba_close])`
1854 | button1Bb_close.click | `(close1Bb, [], [info1Bb, button1Bb_open, button1Bb_close])`
1856 | gr.TabItem | `('1C-' + i18n('推理'))`
1857 | gr.Markdown | `(value=i18n('选择训练完存放在SoVITS_weights和GPT_weights下的模型。默认的几个是底模，体验5秒Zero Shot TTS不训练推理用。'))`
1862 | gr.Row | `()`
1863 | gr.Column | `(scale=2)`
1864 | gr.Row | `()`
1865 | gr.Dropdown | `(label=i18n('GPT模型列表'), choices=GPT_names, value=GPT_names[-1], interactive=True)`
1871 | gr.Dropdown | `(label=i18n('SoVITS模型列表'), choices=SoVITS_names, value=SoVITS_names[0], interactive=True)`
1877 | gr.Column | `(scale=2)`
1878 | gr.Row | `()`
1879 | gr.Textbox | `(label=i18n('GPU卡号,只能填1个整数'), value=gpus, interactive=True)`
1882 | gr.Button | `(i18n('刷新模型路径'), variant='primary')`
1883 | refresh_button.click | `(fn=change_choices, inputs=[], outputs=[SoVITS_dropdown, GPT_dropdown])`
1884 | gr.Row | `(equal_height=True)`
1885 | gr.Row | `()`
1886 | gr.Checkbox | `(label=i18n('启用并行推理版本'), value=False, interactive=True, show_label=True)`
1889 | gr.Button | `(value=process_info(process_name_tts, 'open'), variant='primary', visible=True)`
1892 | gr.Button | `(value=process_info(process_name_tts, 'close'), variant='primary', visible=False)`
1895 | gr.Column | `()`
1896 | gr.Textbox | `(label=process_info(process_name_tts, 'info'), scale=2)`
1897 | open_tts.click | `(change_tts_inference, [bert_pretrained_dir, cnhubert_base_dir, gpu_number_1C, GPT_dropdown, SoVITS_dropdown, batched_infer_enabled], [tts_info, open_tts, close_tts])`
1909 | close_tts.click | `(change_tts_inference, [bert_pretrained_dir, cnhubert_base_dir, gpu_number_1C, GPT_dropdown, SoVITS_dropdown, batched_infer_enabled], [tts_info, open_tts, close_tts])`
1921 | button1Ba_open.click | `(open1Ba, [version_checkbox, batch_size, total_epoch, exp_name, text_low_lr_rate, if_save_latest, if_save_every_weights, save_every_epoch, gpu_numbers1Ba, pretrained_s2G, pretrained_s2D, if_grad_ckpt, lora_rank], [info1Ba, button1Ba_open, button1Ba_close, SoVITS_dropdown, GPT_dropdown])`
1940 | button1Bb_open.click | `(open1Bb, [batch_size1Bb, total_epoch1Bb, exp_name, if_dpo, if_save_latest1Bb, if_save_every_weights1Bb, save_every_epoch1Bb, gpu_numbers1Bb, pretrained_s1], [info1Bb, button1Bb_open, button1Bb_close, SoVITS_dropdown, GPT_dropdown])`
1955 | version_checkbox.change | `(switch_version, [version_checkbox], [pretrained_s2G, pretrained_s2D, pretrained_s1, GPT_dropdown, SoVITS_dropdown, batch_size, total_epoch, save_every_epoch, text_low_lr_rate, if_grad_ckpt, batched_infer_enabled, lora_rank])`
1974 | gr.TabItem | `(i18n('2-GPT-SoVITS-变声'))`
1975 | gr.Markdown | `(value=i18n('施工中，请静候佳音'))`

## api.py

行 | 控件或调用 | 参数
---|---|---
179 | __init__ | `self, path, text, language`
184 | is_ready | `self`
188 | is_empty | `*items`
195 | is_full | `*items`
206 | clean_hifigan_model | ``
218 | clean_bigvgan_model | ``
229 | clean_sv_cn_model | ``
240 | init_bigvgan | ``
258 | init_hifigan | `version='v4'`
293 | init_sv_cn | ``
301 | resample | `audio_tensor, sr0, sr1, device`
315 | norm_spec | `x`
319 | denorm_spec | `x`
354 | audio_sr | `audio, sr`
368 | __init__ | `self, name, gpt, sovits, phones=None, bert=None, prompt=None`
381 | __init__ | `self, vq_model, hps`
389 | get_sovits_weights | `sovits_path`
470 | __init__ | `self, max_sec, t2s_model`
479 | get_gpt_weights | `gpt_path`
496 | change_gpt_sovits_weights | `gpt_path, sovits_path`
507 | get_bert_feature | `text, word2ph`
524 | clean_text_inf | `text, language, version`
531 | get_bert_inf | `phones, word2ph, norm_text, language`
547 | get_phones_and_bert | `text, language, version, final=False`
615 | __init__ | `self, input_dict`
623 | __getattr__ | `self, item`
629 | __setattr__ | `self, key, value`
635 | __delattr__ | `self, item`
642 | get_spepc | `hps, filename, dtype, device, is_v2pro=False`
672 | pack_audio | `audio_bytes, data, rate`
684 | pack_ogg | `audio_bytes, data, rate`
701 | handle_pack_ogg | ``
730 | pack_raw | `audio_bytes, data, rate`
736 | pack_wav | `audio_bytes, rate`
748 | pack_aac | `audio_bytes, data, rate`
785 | read_clean_buffer | `audio_bytes`
793 | cut_text | `text, punc`
811 | only_punc | `text`
832 | get_tts_wav | `ref_wav_path, prompt_text, prompt_language, text, text_language, top_k=15, top_p=0.6, temperature=0.6, speed=1, inp_refs=None, sample_steps=None, if_sr=False, spk='default', cfg_rate=None`
1085 | handle_control | `command`
1093 | handle_change | `path, text, language`
1114 | handle | `refer_wav_path, prompt_text, prompt_language, text, text_language, cut_punc, top_k, top_p, temperature, speed, inp_refs, sample_steps, if_sr, cfg_rate=None`
1209 | parser.add_argument | `('-s', '--sovits_path', type=str, default=g_config.sovits_path, help='SoVITS模型路径')`
1210 | parser.add_argument | `('-g', '--gpt_path', type=str, default=g_config.gpt_path, help='GPT模型路径')`
1211 | parser.add_argument | `('-dr', '--default_refer_path', type=str, default='', help='默认参考音频路径')`
1212 | parser.add_argument | `('-dt', '--default_refer_text', type=str, default='', help='默认参考音频文本')`
1213 | parser.add_argument | `('-dl', '--default_refer_language', type=str, default='', help='默认参考音频语种')`
1214 | parser.add_argument | `('-d', '--device', type=str, default=g_config.infer_device, help='cuda / cpu')`
1215 | parser.add_argument | `('-a', '--bind_addr', type=str, default='0.0.0.0', help='default: 0.0.0.0')`
1216 | parser.add_argument | `('-p', '--port', type=int, default=g_config.api_port, help='default: 9880')`
1217 | parser.add_argument | `('-fp', '--full_precision', action='store_true', default=False, help='覆盖config.is_half为False, 使用全精度')`
1220 | parser.add_argument | `('-hp', '--half_precision', action='store_true', default=False, help='覆盖config.is_half为True, 使用半精度')`
1225 | parser.add_argument | `('-sm', '--stream_mode', type=str, default='close', help='流式返回模式, close / normal / keepalive')`
1226 | parser.add_argument | `('-mt', '--media_type', type=str, default='wav', help='音频编码格式, wav / ogg / aac')`
1227 | parser.add_argument | `('-st', '--sub_type', type=str, default='int16', help='音频数据类型, int16 / int32')`
1228 | parser.add_argument | `('-cp', '--cut_punc', type=str, default='', help='文本切分符号设定, 符号范围,.;?!、，。？！；：…')`
1230 | parser.add_argument | `('-hb', '--hubert_path', type=str, default=g_config.cnhubert_path, help='覆盖config.cnhubert_path')`
1231 | parser.add_argument | `('-b', '--bert_path', type=str, default=g_config.bert_path, help='覆盖config.bert_path')`

## api_v2.py

行 | 控件或调用 | 参数
---|---|---
138 | parser.add_argument | `('-c', '--tts_config', type=str, default='GPT_SoVITS/configs/tts_infer.yaml', help='tts_infer路径')`
139 | parser.add_argument | `('-a', '--bind_addr', type=str, default='127.0.0.1', help='default: 127.0.0.1')`
140 | parser.add_argument | `('-p', '--port', type=int, default='9880', help='default: 9880')`
187 | pack_ogg | `io_buffer: BytesIO, data: np.ndarray, rate: int`
204 | handle_pack_ogg | ``
233 | pack_raw | `io_buffer: BytesIO, data: np.ndarray, rate: int`
238 | pack_wav | `io_buffer: BytesIO, data: np.ndarray, rate: int`
244 | pack_aac | `io_buffer: BytesIO, data: np.ndarray, rate: int`
274 | pack_audio | `io_buffer: BytesIO, data: np.ndarray, rate: int, media_type: str`
288 | wave_header_chunk | `frame_input=b'', channels=1, sample_width=2, sample_rate=32000`
303 | handle_control | `command: str`
311 | check_params | `req: dict`
428 | streaming_generator | `tts_generator: Generator, media_type: str`

## config.py

行 | 控件或调用 | 参数
---|---|---
92 | custom_sort_key | `s`
100 | get_weights_names | ``
130 | change_choices | ``
163 | get_device_dtype_sm | `idx: int`
213 | __init__ | `self`

## GPT_SoVITS/inference_webui.py

行 | 控件或调用 | 参数
---|---|---
16 | set_high_priority | ``
107 | set_seed | `seed`
177 | get_bert_feature | `text, word2ph`
194 | __init__ | `self, input_dict`
202 | __getattr__ | `self, item`
208 | __setattr__ | `self, key, value`
214 | __delattr__ | `self, item`
237 | change_sovits_weights | `sovits_path, prompt_language=None, text_language=None`
250 | gr.Warning | `(info)`
395 | change_gpt_weights | `gpt_path`
430 | clean_hifigan_model | ``
441 | clean_bigvgan_model | ``
452 | clean_sv_cn_model | ``
463 | init_bigvgan | ``
482 | init_hifigan | ``
516 | init_sv_cn | ``
536 | _resampy_gpu_filter | `sr0, sr1, device`
547 | resample | `audio_tensor, sr0, sr1, device, match_librosa=False`
604 | load_audio_gpu | `path, target_sr, device, mono=True, match_librosa=False`
614 | get_spepc | `hps, filename, dtype, device, is_v2pro=False`
649 | clean_text_inf | `text, language, version`
659 | get_bert_inf | `phones, word2ph, norm_text, language`
689 | get_first | `text`
698 | get_phones_and_bert | `text, language, version, final=False`
773 | norm_spec | `x`
777 | denorm_spec | `x`
809 | merge_short_text_in_array | `texts, threshold`
830 | audio_sr | `audio, sr`
838 | gr.Warning | `(i18n('你没有下载超分模型的参数，因此不进行超分。如想超分请先参照教程把文件下载好'))`
848 | get_tts_wav | `ref_wav_path, prompt_text, prompt_language, text, text_language, how_to_cut=i18n('不切'), top_k=20, top_p=0.6, temperature=0.6, ref_free=False, speed=1, if_freeze=False, inp_refs=None, sample_steps=None, if_sr=False, pause_second=0.3, use_cuda_graph=True, use_flash_attention=True, cfg_rate=None`
878 | gr.Warning | `(i18n('请上传参考音频'))`
882 | gr.Warning | `(i18n('请填入推理文本'))`
920 | gr.Warning | `(i18n('参考音频在3~10秒范围外，请更换！'))`
1139 | split | `todo_text`
1158 | cut1 | `inp`
1173 | cut2 | `inp`
1198 | cut3 | `inp`
1205 | cut4 | `inp`
1213 | cut5 | `inp`
1237 | custom_sort_key | `s`
1245 | process_text | `texts`
1257 | html_center | `text, label='p'`
1263 | html_left | `text, label='p'`
1269 | gr.Blocks | `(title='GPT-SoVITS WebUI', analytics_enabled=False, js=js, css=css)`
1270 | gr.HTML | `(top_html.format(i18n('本软件以MIT协议开源, 作者不对软件具备任何控制力, 使用软件者、传播软件导出的声音者自负全责.') + i18n('如不认可该条款, 则不能使用或引用软件包内任何代码和文件. 详见根目录LICENSE.')), elem_classes='markdown')`
1277 | gr.Group | `()`
1278 | gr.Markdown | `(html_center(i18n('模型切换'), 'h3'))`
1279 | gr.Row | `()`
1280 | gr.Dropdown | `(label=i18n('GPT模型列表'), choices=sorted(GPT_names, key=custom_sort_key), value=next((name for name, path in name2gpt_path.items() if path == gpt_path), gpt_path), interactive=True, scale=14)`
1287 | gr.Dropdown | `(label=i18n('SoVITS模型列表'), choices=sorted(SoVITS_names, key=custom_sort_key), value=next((name for name, path in name2sovits_path.items() if path == sovits_path), sovits_path), interactive=True, scale=14)`
1294 | gr.Button | `(i18n('刷新模型路径'), variant='primary', scale=14)`
1295 | refresh_button.click | `(fn=change_choices, inputs=[], outputs=[SoVITS_dropdown, GPT_dropdown])`
1296 | gr.Markdown | `(html_center(i18n('*请上传并填写参考信息'), 'h3'))`
1297 | gr.Row | `()`
1298 | gr.Audio | `(label=i18n('请上传3~10秒内参考音频，超过会报错！'), type='filepath', scale=13)`
1299 | gr.Column | `(scale=13)`
1300 | gr.Checkbox | `(label=i18n('开启无参考文本模式。不填参考文本亦相当于开启。') + i18n('v3、v4、v5 均不支持无参考文本模式，请填写参考文本！'), value=False, interactive=True if model_version not in v3v4set else False, show_label=True, scale=1)`
1308 | gr.Markdown | `(html_left(i18n('使用无参考文本模式时建议使用微调的GPT') + '<br>' + i18n('听不清参考音频说的啥(不晓得写啥)可以开。开启后无视填写的参考文本。')))`
1315 | gr.Textbox | `(label=i18n('参考音频的文本'), value='', lines=5, max_lines=5, scale=1)`
1316 | gr.Column | `(scale=14)`
1317 | gr.Row | `()`
1318 | gr.Dropdown | `(label=i18n('参考音频的语种'), choices=list(dict_language.keys()), value=i18n('中文'), scale=1)`
1323 | gr.Slider | `(minimum=0, maximum=2, step=0.05, value=0.0, label='CFG', visible=False, interactive=False, scale=1)`
1329 | gr.File | `(label=i18n('可选项：通过拖拽多个文件上传多个参考音频（建议同性），平均融合他们的音色。如不填写此项，音色由左侧单个参考音频控制。如是微调模型，建议参考音频全部在微调训练集音色内，底模不用管。'), file_count='multiple')`
1336 | gr.File | `(label=i18n('可选项：通过拖拽多个文件上传多个参考音频（建议同性），平均融合他们的音色。如不填写此项，音色由左侧单个参考音频控制。如是微调模型，建议参考音频全部在微调训练集音色内，底模不用管。'), file_count='multiple', visible=False)`
1345 | gr.Radio | `(label=i18n('采样步数,如果觉得电,提高试试,如果觉得慢,降低试试'), value=32 if model_version == 'v3' else 8, choices=[4, 8, 16, 32], visible=True)`
1352 | gr.Radio | `(label=i18n('采样步数,如果觉得电,提高试试,如果觉得慢,降低试试'), choices=[4, 8, 16, 32], visible=False, value=32 if model_version == 'v3' else 8)`
1359 | gr.Checkbox | `(label=i18n('v3输出如果觉得闷可以试试开超分'), value=False, interactive=True, show_label=True, visible=False if model_version != 'v3' else True)`
1366 | gr.Markdown | `(html_center(i18n('*请填写需要合成的目标文本和语种模式'), 'h3'))`
1367 | gr.Row | `()`
1368 | gr.Column | `(scale=13)`
1369 | gr.Textbox | `(label=i18n('需要合成的文本'), value='', lines=26, max_lines=26)`
1370 | gr.Column | `(scale=7)`
1371 | gr.Dropdown | `(label=i18n('需要合成的语种') + i18n('.限制范围越小判别效果越好。'), choices=list(dict_language.keys()), value=i18n('中文'), scale=1)`
1377 | gr.Dropdown | `(label=i18n('怎么切'), choices=[i18n('不切'), i18n('凑四句一切'), i18n('凑50字一切'), i18n('按中文句号。切'), i18n('按英文句号.切'), i18n('按标点符号切')], value=i18n('凑四句一切'), interactive=True, scale=1)`
1391 | gr.Markdown | `(value=html_center(i18n('语速调整，高为更快')))`
1392 | gr.Checkbox | `(label=i18n('是否直接对上次合成结果调整语速和音色。防止随机性。'), value=False, interactive=True, show_label=True, scale=1)`
1399 | gr.Row | `()`
1400 | gr.Slider | `(minimum=0.6, maximum=1.65, step=0.05, label=i18n('语速'), value=1, interactive=True, scale=1)`
1403 | gr.Slider | `(minimum=0.1, maximum=0.5, step=0.01, label=i18n('句间停顿秒数'), value=0.3, interactive=True, scale=1)`
1412 | gr.Markdown | `(html_center(i18n('GPT采样参数(无参考文本时不要太低。不懂就用默认)：')))`
1413 | gr.Slider | `(minimum=1, maximum=100, step=1, label=i18n('top_k'), value=15, interactive=True, scale=1)`
1416 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('top_p'), value=1, interactive=True, scale=1)`
1419 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('temperature'), value=1, interactive=True, scale=1)`
1426 | gr.Row | `()`
1427 | gr.Button | `(value=i18n('合成语音'), variant='primary', size='lg', scale=25)`
1428 | gr.Checkbox | `(label='CUDA Graph ' + i18n('加速'), value=graph_available, interactive=graph_available, show_label=True, scale=5, visible=graph_available)`
1436 | gr.Checkbox | `(label='flash_attn加速', value=flash_attn_supported, interactive=flash_attn_supported, show_label=True, scale=5, visible=flash_attn_supported)`
1444 | gr.Audio | `(label=i18n('输出的语音'), scale=14)`
1446 | inference_button.click | `(get_tts_wav, [inp_ref, prompt_text, prompt_language, text, text_language, how_to_cut, top_k, top_p, temperature, ref_text_free, speed, if_freeze, inp_refs, sample_steps, if_sr_Checkbox, pause_second_slider, use_cuda_graph_checkbox, flash_attn_checkbox, cfg_rate], [output])`
1471 | SoVITS_dropdown.change | `(change_sovits_weights, [SoVITS_dropdown, prompt_language, text_language], [prompt_language, text_language, prompt_text, prompt_language, text, text_language, sample_steps, inp_refs, ref_text_free, if_sr_Checkbox, inference_button, cfg_rate])`
1489 | GPT_dropdown.change | `(change_gpt_weights, [GPT_dropdown], [])`

## GPT_SoVITS/inference_webui_fast.py

行 | 控件或调用 | 参数
---|---|---
16 | set_high_priority | ``
155 | inference | `text, text_lang, ref_audio_path, aux_ref_audio_paths, prompt_text, prompt_lang, top_k, top_p, temperature, text_split_method, batch_size, speed_factor, ref_text_free, split_bucket, fragment_interval, seed, keep_random, use_cuda_graph, use_flash_attention, repetition_penalty, sample_steps=None, super_sampling=False, cfg_rate=None`
216 | gr.Warning | `(i18n('v3、v4、v5 均不支持无参考文本模式，请填写参考文本！'))`
219 | custom_sort_key | `s`
248 | change_sovits_weights | `sovits_path, prompt_language=None, text_language=None`
258 | gr.Warning | `(info)`
320 | change_gpt_weights | `gpt_path`
326 | gr.Blocks | `(title='GPT-SoVITS WebUI', analytics_enabled=False, js=js, css=css)`
327 | gr.HTML | `(top_html.format(i18n('本软件以MIT协议开源, 作者不对软件具备任何控制力, 使用软件者、传播软件导出的声音者自负全责.') + i18n('如不认可该条款, 则不能使用或引用软件包内任何代码和文件. 详见根目录LICENSE.')), elem_classes='markdown')`
335 | gr.Column | `()`
337 | gr.Markdown | `(value=i18n('模型切换'))`
338 | gr.Row | `()`
339 | gr.Dropdown | `(label=i18n('GPT模型列表'), choices=sorted(GPT_names, key=custom_sort_key), value=next((name for name, path in name2gpt_path.items() if path == gpt_path), gpt_path), interactive=True)`
345 | gr.Dropdown | `(label=i18n('SoVITS模型列表'), choices=sorted(SoVITS_names, key=custom_sort_key), value=next((name for name, path in name2sovits_path.items() if path == sovits_path), sovits_path), interactive=True)`
351 | gr.Button | `(i18n('刷新模型路径'), variant='primary')`
352 | refresh_button.click | `(fn=change_choices, inputs=[], outputs=[SoVITS_dropdown, GPT_dropdown])`
354 | gr.Row | `()`
355 | gr.Column | `()`
356 | gr.Markdown | `(value=i18n('*请上传并填写参考信息'))`
357 | gr.Row | `()`
358 | gr.Audio | `(label=i18n('主参考音频(请上传3~10秒内参考音频，超过会报错！)'), type='filepath')`
359 | gr.File | `(label=i18n('辅参考音频(可选多个，或不选)'), file_count='multiple', visible=True if model_version != 'v3' else False)`
364 | gr.Textbox | `(label=i18n('主参考音频的文本'), value='', lines=2)`
365 | gr.Row | `()`
366 | gr.Dropdown | `(label=i18n('主参考音频的语种'), choices=list(dict_language.keys()), value=i18n('中文'), scale=1)`
369 | gr.Slider | `(minimum=0, maximum=2, step=0.05, value=1.3 if model_version == 'v5dev' else 0.0, label='CFG', visible=model_version in V5_VERSIONS, interactive=True, scale=1)`
374 | gr.Column | `()`
375 | gr.Checkbox | `(label=i18n('开启无参考文本模式。不填参考文本亦相当于开启。') + i18n('v3、v4、v5 均不支持无参考文本模式，请填写参考文本！'), value=False, interactive=True if model_version != 'v3' else False, show_label=True)`
382 | gr.Markdown | `(i18n('使用无参考文本模式时建议使用微调的GPT') + '<br>' + i18n('听不清参考音频说的啥(不晓得写啥)可以开。开启后无视填写的参考文本。'))`
388 | gr.Column | `()`
389 | gr.Markdown | `(value=i18n('*请填写需要合成的目标文本和语种模式'))`
390 | gr.Textbox | `(label=i18n('需要合成的文本'), value='', lines=20, max_lines=20)`
391 | gr.Dropdown | `(label=i18n('需要合成的文本的语种'), choices=list(dict_language.keys()), value=i18n('中文'))`
395 | gr.Group | `()`
396 | gr.Markdown | `(value=i18n('推理设置'))`
397 | gr.Row | `()`
398 | gr.Column | `()`
399 | gr.Row | `()`
400 | gr.Slider | `(minimum=1, maximum=200, step=1, label=i18n('batch_size'), value=1 if model_version in V5_VERSIONS else 20, interactive=True)`
404 | gr.Radio | `(label='Euler steps (V3/V4/V5)', value=4 if model_version == 'v5turbo' else 32, choices=[4, 8, 16, 32], visible=True)`
407 | gr.Row | `()`
408 | gr.Slider | `(minimum=0.01, maximum=1, step=0.01, label=i18n('分段间隔(秒)'), value=0.3, interactive=True)`
411 | gr.Slider | `(minimum=0.6, maximum=1.65, step=0.05, label='语速', value=1.0, interactive=True)`
414 | gr.Row | `()`
415 | gr.Slider | `(minimum=1, maximum=100, step=1, label=i18n('top_k'), value=15, interactive=True)`
416 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('top_p'), value=1, interactive=True)`
417 | gr.Row | `()`
418 | gr.Slider | `(minimum=0, maximum=1, step=0.05, label=i18n('temperature'), value=1, interactive=True)`
421 | gr.Slider | `(minimum=0, maximum=2, step=0.05, label=i18n('重复惩罚'), value=1.35, interactive=True)`
425 | gr.Column | `()`
426 | gr.Row | `()`
427 | gr.Dropdown | `(label=i18n('怎么切'), choices=[i18n('不切'), i18n('凑四句一切'), i18n('凑50字一切'), i18n('按中文句号。切'), i18n('按英文句号.切'), i18n('按标点符号切')], value=i18n('凑四句一切'), interactive=True, scale=1)`
441 | gr.Checkbox | `(label=i18n('音频超采样(仅对V3生效))'), value=False, interactive=True, show_label=True)`
445 | gr.Row | `()`
446 | gr.Checkbox | `(label='CUDA Graph', value=graph_available, visible=graph_available, interactive=graph_available)`
449 | gr.Checkbox | `(label='flash_attn加速', value=flash_attn_supported, visible=flash_attn_supported, interactive=flash_attn_supported)`
453 | gr.Checkbox | `(label=i18n('数据分桶(并行推理时会降低一点计算量)'), value=True, interactive=True, show_label=True)`
460 | gr.Row | `()`
461 | gr.Number | `(label=i18n('随机种子'), value=-1)`
462 | gr.Checkbox | `(label=i18n('保持随机'), value=True, interactive=True, show_label=True)`
464 | gr.Audio | `(label=i18n('输出的语音'))`
465 | gr.Row | `()`
466 | gr.Button | `(i18n('合成语音'), variant='primary')`
467 | gr.Button | `(i18n('终止合成'), variant='primary')`
469 | inference_button.click | `(inference, [text, text_language, inp_ref, inp_refs, prompt_text, prompt_language, top_k, top_p, temperature, how_to_cut, batch_size, speed_factor, ref_text_free, split_bucket, fragment_interval, seed, keep_random, use_cuda_graph, use_flash_attention, repetition_penalty, sample_steps, super_sampling, cfg_rate], [output, seed])`
498 | stop_infer.click | `(tts_pipeline.stop, [], [])`
499 | SoVITS_dropdown.change | `(change_sovits_weights, [SoVITS_dropdown, prompt_language, text_language], [prompt_language, text_language, prompt_text, prompt_language, text, text_language, sample_steps, inp_refs, ref_text_free, inference_button, cfg_rate])`
516 | GPT_dropdown.change | `(change_gpt_weights, [GPT_dropdown], [])`
518 | gr.Group | `()`
519 | gr.Markdown | `(value=i18n('文本切分工具。太长的文本合成出来效果不一定好，所以太长建议先切。合成会根据文本的换行分开合成再拼起来。'))`
524 | gr.Row | `()`
525 | gr.Textbox | `(label=i18n('需要合成的切分前文本'), value='', lines=4)`
526 | gr.Column | `()`
527 | gr.Radio | `(label=i18n('怎么切'), choices=[i18n('不切'), i18n('凑四句一切'), i18n('凑50字一切'), i18n('按中文句号。切'), i18n('按英文句号.切'), i18n('按标点符号切')], value=i18n('凑四句一切'), interactive=True)`
540 | gr.Button | `(i18n('切分'), variant='primary')`
542 | to_cut | `text_inp, how_to_cut`
548 | gr.Textbox | `(label=i18n('切分后文本'), value='', lines=4)`
549 | cut_text.click | `(to_cut, [text_inp, _how_to_cut], [text_opt])`
550 | gr.Markdown | `(value=i18n('后续将支持转音素、手工修改音素、语音合成分步执行。'))`

## tools/uvr5/webui.py

行 | 控件或调用 | 参数
---|---|---
33 | html_left | `text, label='p'`
39 | html_center | `text, label='p'`
45 | uvr | `model_name, inp_root, save_root_vocal, paths, save_root_ins, agg, format0`
128 | gr.Blocks | `(title='UVR5 WebUI', analytics_enabled=False)`
129 | gr.Markdown | `(value=i18n('本软件以MIT协议开源, 作者不对软件具备任何控制力, 使用软件者、传播软件导出的声音者自负全责.') + '<br>' + i18n('如不认可该条款, 则不能使用或引用软件包内任何代码和文件. 详见根目录LICENSE.'))`
134 | gr.Group | `()`
135 | gr.Markdown | `(html_center(i18n('伴奏人声分离&去混响&去回声'), 'h2'))`
136 | gr.Group | `()`
137 | gr.Markdown | `(value=html_left(i18n('人声伴奏分离批量处理， 使用UVR5模型。') + '<br>' + i18n('合格的文件夹路径格式举例： E:\\codes\\py39\\vits_vc_gpu\\白鹭霜华测试样例(去文件管理器地址栏拷就行了)。') + '<br>' + i18n('模型分为三类：') + '<br>' + i18n('1、保留人声：不带和声的音频选这个，对主人声保留比HP5更好。内置HP2和HP3两个模型，HP3可能轻微漏伴奏但对主人声保留比HP2稍微好一丁点；') + '<br>' + i18n('2、仅保留主人声：带和声的音频选这个，对主人声可能有削弱。内置HP5一个模型；') + '<br>' + i18n('3、去混响、去延迟模型（by FoxJoy）：') + '<br>\u2003\u2003' + i18n('(1)MDX-Net(onnx_dereverb):对于双通道混响是最好的选择，不能去除单通道混响；') + '<br>&emsp;' + i18n('(234)DeEcho:去除延迟效果。Aggressive比Normal去除得更彻底，DeReverb额外去除混响，可去除单声道混响，但是对高频重的板式混响去不干净。') + '<br>' + i18n('去混响/去延迟，附：') + '<br>' + i18n('1、DeEcho-DeReverb模型的耗时是另外2个DeEcho模型的接近2倍；') + '<br>' + i18n('2、MDX-Net-Dereverb模型挺慢的；') + '<br>' + i18n('3、个人推荐的最干净的配置是先MDX-Net再DeEcho-Aggressive。'), 'h4'))`
171 | gr.Row | `()`
172 | gr.Column | `()`
173 | gr.Dropdown | `(label=i18n('模型'), choices=uvr5_names)`
174 | gr.Textbox | `(label=i18n('输入待处理音频文件夹路径'), placeholder='C:\\Users\\Desktop\\todo-songs')`
178 | gr.File | `(file_count='multiple', label=i18n('也可批量输入音频文件, 二选一, 优先读文件夹'))`
181 | gr.Column | `()`
182 | gr.Slider | `(minimum=0, maximum=20, step=1, label=i18n('人声提取激进程度'), value=10, interactive=True, visible=False)`
191 | gr.Textbox | `(label=i18n('指定输出主人声文件夹'), value='output/uvr5_opt')`
192 | gr.Textbox | `(label=i18n('指定输出非主人声文件夹'), value='output/uvr5_opt')`
193 | gr.Radio | `(label=i18n('导出文件格式'), choices=['wav', 'flac', 'mp3', 'm4a'], value='flac', interactive=True)`
199 | gr.Column | `()`
200 | gr.Row | `()`
201 | gr.Button | `(i18n('转换'), variant='primary')`
202 | gr.Row | `()`
203 | gr.Textbox | `(label=i18n('输出信息'), lines=3)`
204 | but2.click | `(uvr, [model_choose, dir_wav_input, opt_vocal_root, wav_inputs, opt_ins_root, agg, format0], [vc_output4], api_name='uvr_convert')`

## tools/subfix_webui.py

行 | 控件或调用 | 参数
---|---|---
38 | reload_data | `index, batch`
50 | b_change_index | `index, batch`
80 | b_next_index | `index, batch`
88 | b_previous_index | `index, batch`
96 | b_submit_change | `*text_list`
110 | b_delete_audio | `*checkbox_list`
134 | b_invert_selection | `*checkbox_list`
139 | get_next_path | `filename`
149 | b_audio_split | `audio_breakpoint, *checkbox_list`
178 | b_merge_audio | `interval_r, *checkbox_list`
222 | b_save_json | ``
228 | b_save_list | ``
238 | b_load_json | ``
246 | b_load_list | ``
262 | b_save_file | ``
269 | b_load_file | ``
276 | set_global | `load_json, load_list, json_key_text, json_key_path, batch`
299 | parser.add_argument | `('--load_json', default='None', help='source file, like demo.json')`
300 | parser.add_argument | `('--is_share', default='False', help='whether webui is_share=True')`
301 | parser.add_argument | `('--load_list', default='None', help='source file, like demo.list')`
302 | parser.add_argument | `('--webui_port_subfix', default=9871, help='source file, like demo.list')`
303 | parser.add_argument | `('--json_key_text', default='text', help='the text key name in json, Default: text')`
304 | parser.add_argument | `('--json_key_path', default='wav_path', help='the path key name in json, Default: wav_path')`
305 | parser.add_argument | `('--g_batch', default=10, help='max number g_batch wav to display, Default: 10')`
311 | gr.Blocks | `(analytics_enabled=False)`
312 | gr.Markdown | `(value=i18n('Submit Text: 将当前页所有文本框内容手工保存到内存和文件(翻页前后或者退出标注页面前如果没点这个按钮，你再翻回来就回滚了，白忙活。)'))`
317 | gr.Row | `()`
318 | gr.Button | `('Change Index')`
319 | gr.Button | `('Submit Text')`
320 | gr.Button | `('Merge Audio')`
321 | gr.Button | `('Delete Audio')`
322 | gr.Button | `('Previous Index')`
323 | gr.Button | `('Next Index')`
325 | gr.Row | `()`
326 | gr.Slider | `(minimum=0, maximum=g_max_json_index, value=g_index, step=1, label='Index', scale=3)`
327 | gr.Slider | `(minimum=0, maximum=120.0, value=0, step=0.1, label='Audio Split Point(s)', scale=3)`
330 | gr.Button | `('Split Audio', scale=1)`
331 | gr.Button | `('Save File', visible=True, scale=1)`
332 | gr.Button | `('Invert Selection', scale=1)`
334 | gr.Row | `()`
335 | gr.Column | `()`
337 | gr.Row | `()`
338 | gr.Textbox | `(label='Text', visible=True, scale=5)`
339 | gr.Audio | `(label='Output Audio', visible=True, scale=5)`
340 | gr.Checkbox | `(label='Yes', show_label=True, info='Choose Audio', scale=1)`
345 | gr.Row | `()`
346 | gr.Slider | `(minimum=1, maximum=g_batch, value=g_batch, step=1, label='Batch Size', scale=3, interactive=False)`
349 | gr.Slider | `(minimum=0, maximum=2, value=0, step=0.01, label='Interval', scale=3)`
350 | gr.Button | `('Light Theme', link='?__theme=light', scale=1)`
351 | gr.Button | `('Dark Theme', link='?__theme=dark', scale=1)`
353 | btn_change_index.click | `(b_change_index, inputs=[index_slider, batchsize_slider], outputs=[*g_text_list, *g_audio_list, *g_checkbox_list])`
362 | btn_submit_change.click | `(b_submit_change, inputs=[*g_text_list], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
370 | btn_previous_index.click | `(b_previous_index, inputs=[index_slider, batchsize_slider], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
379 | btn_next_index.click | `(b_next_index, inputs=[index_slider, batchsize_slider], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
388 | btn_delete_audio.click | `(b_delete_audio, inputs=[*g_checkbox_list], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
394 | btn_merge_audio.click | `(b_merge_audio, inputs=[interval_slider, *g_checkbox_list], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
400 | btn_audio_split.click | `(b_audio_split, inputs=[splitpoint_slider, *g_checkbox_list], outputs=[index_slider, *g_text_list, *g_audio_list, *g_checkbox_list])`
406 | btn_invert_selection.click | `(b_invert_selection, inputs=[*g_checkbox_list], outputs=[*g_checkbox_list])`
408 | btn_save_json.click | `(b_save_file)`

## tools/asr/config.py

行 | 控件或调用 | 参数
---|---|---
1 | get_models | ``

## tools/asr/funasr_asr.py

行 | 控件或调用 | 参数
---|---|---
19 | only_asr | `input_file, language, backend='fun-asr-nano'`
29 | is_unregistered_model_error | `exc`
34 | create_fun_asr_nano_model | `device`
52 | create_model | `language='zh', **kwargs`
125 | execute_asr | `input_folder, output_folder, model_size, language, backend='fun-asr-nano'`
155 | parser.add_argument | `('-i', '--input_folder', type=str, required=True, help='Path to the folder containing WAV files.')`
158 | parser.add_argument | `('-o', '--output_folder', type=str, required=True, help='Output folder to store transcriptions.')`
159 | parser.add_argument | `('-s', '--model_size', type=str, default='large', help='Model Size of FunASR is Large')`
160 | parser.add_argument | `('-l', '--language', type=str, default='zh', choices=['zh', 'yue', 'ja', 'en', 'ko', 'auto'], help='Language of the audio files.')`
163 | parser.add_argument | `('-p', '--precision', type=str, default='float16', choices=['float16', 'float32'], help='fp16 or fp32')`

## tools/asr/fasterwhisper_asr.py

行 | 控件或调用 | 参数
---|---|---
42 | download_model | `model_size: str`
104 | execute_asr | `input_folder, output_folder, model_path, language, precision`
155 | parser.add_argument | `('-i', '--input_folder', type=str, required=True, help='Path to the folder containing WAV files.')`
158 | parser.add_argument | `('-o', '--output_folder', type=str, required=True, help='Output folder to store transcriptions.')`
159 | parser.add_argument | `('-s', '--model_size', type=str, default='large-v3', choices=get_models(), help='Model Size of Faster Whisper')`
167 | parser.add_argument | `('-l', '--language', type=str, default='ja', choices=language_code_list, help='Language of the audio files.')`
170 | parser.add_argument | `('-p', '--precision', type=str, default='float16', choices=['float16', 'float32', 'int8'], help='fp16, int8 or fp32')`

## tools/cmd-denoise.py

行 | 控件或调用 | 参数
---|---|---
14 | execute_denoise | `input_folder, output_folder`
27 | parser.add_argument | `('-i', '--input_folder', type=str, required=True, help='Path to the folder containing WAV files.')`
30 | parser.add_argument | `('-o', '--output_folder', type=str, required=True, help='Output folder to store transcriptions.')`
31 | parser.add_argument | `('-p', '--precision', type=str, default='float16', choices=['float16', 'float32'], help='fp16 or fp32')`

## tools/slice_audio.py

行 | 控件或调用 | 参数
---|---|---
13 | slice | `inp, opt_root, threshold, min_length, min_interval, hop_size, max_sil_kept, _max, alpha, i_part, all_part`

## GPT_SoVITS/s1_train.py

行 | 控件或调用 | 参数
---|---|---
30 | __init__ | `self, config, if_save_latest, if_save_every_weights, half_weights_save_dir, exp_name, **kwargs`
46 | on_train_epoch_end | `self, trainer, pl_module`
85 | main | `args`
153 | parser.add_argument | `('-c', '--config_file', type=str, default='configs/s1longer.yaml', help='path of config file')`

## GPT_SoVITS/s2_train.py

行 | 控件或调用 | 参数
---|---|---
53 | main | ``
75 | run | `rank, n_gpus, hps`
91 | _run | `rank, n_gpus, hps, use_ddp`
326 | train_and_evaluate | `rank, epoch, hps, nets, optims, schedulers, scaler, loaders, logger, writers`
590 | evaluate | `hps, generator, eval_loader, writer_eval`

## GPT_SoVITS/s2_train_v3_lora.py

行 | 控件或调用 | 参数
---|---|---
54 | main | ``
76 | run | `rank, n_gpus, hps`
92 | _run | `rank, n_gpus, hps, use_ddp`
161 | get_model | `hps`
169 | get_optim | `net_g`
177 | model2cuda | `net_g, rank`
270 | train_and_evaluate | `rank, epoch, hps, nets, optims, schedulers, scaler, loaders, logger, writers`

## GPT_SoVITS/prepare_datasets/1-get-text.py

行 | 控件或调用 | 参数
---|---|---
37 | my_save | `fea, path`
68 | get_bert_feature | `text, word2ph`
86 | process | `data, res`

## GPT_SoVITS/prepare_datasets/2-get-hubert-wav32k.py

行 | 控件或调用 | 参数
---|---|---
45 | my_save | `fea, path`
78 | name2go | `wav_name, wav_path`

## GPT_SoVITS/prepare_datasets/2-get-sv.py

行 | 控件或调用 | 参数
---|---|---
33 | my_save | `fea, path`
59 | __init__ | `self, device, is_half`
72 | compute_embedding3 | `self, wav`
87 | name2go | `wav_name, wav_path`

## GPT_SoVITS/prepare_datasets/3-get-semantic.py

行 | 控件或调用 | 参数
---|---|---
89 | name2go | `wav_name, lines`
