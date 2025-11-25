// js/memory.js
import { firstFit } from './firstFit.js';
import { bestFit } from './bestFit.js';
import { worstFit } from './worstFit.js';
import { addProcess, getProcessByPid, updateProcess, getProcesses } from './helpers.js';

class Partition {
    constructor(size) {
        this.size = size;
        this.processes = [];
        this.max_empty_size = size;
    }

    reset() {
        this.processes = [];
        this.max_empty_size = this.size;
    }

    update_max_empty_size() {
        const status_map = this.get_status_map();
        this.max_empty_size = 0;
        let max_empty = 0;
        for (let i = 0; i < this.size; i++) {
            if (!status_map[i]) {
                max_empty++;
                this.max_empty_size = Math.max(this.max_empty_size, max_empty);
            } else {
                max_empty = 0;
            }
        }
    }

    allocate(process) {
        if (process.memorySize > this.max_empty_size) return false;
        const status_map = this.get_status_map();
        for (let i = 0; i <= this.size - process.memorySize; i++) {
            let fits = true;
            for (let j = i; j < i + process.memorySize; j++) {
                if (status_map[j]) {
                    fits = false;
                    break;
                }
            }
            if (fits) {
                process.offset = i;
                process.allocated_size = this.size;
                process.internal_frag = this.size - process.memorySize;
                this.processes.push(process.pid);
                updateProcess(process);
                this.update_max_empty_size();
                return true;
            }
        }
        return false;
    }

    deallocate(pid) {
        const index = this.processes.findIndex(id => id === pid);
        if (index !== -1) {
            this.processes.splice(index, 1);
            const p = getProcessByPid(pid);
            if (p) {
                p.offset = 0;
                p.allocated_size = 0;
                p.internal_frag = 0;
                p.partitionIndex = -1;
                p.status = 'terminated';
                updateProcess(p);
            }
            this.update_max_empty_size();
            return true;
        }
        return false;
    }

    get_status_map() {
        const status_map = new Array(this.size).fill(false);
        for (const pid of this.processes) {
            const p = getProcessByPid(pid);
            if (p) {
                for (let i = p.offset; i < p.offset + p.memorySize; i++) {
                    status_map[i] = true;
                }
            }
        }
        return status_map;
    }
}

class CPUBuffer {
    constructor(size) {
        this.size = size;
        this.processes = [];
        this.utilization = 0;
    }

    addProcess(process) {
        this.processes.push(process.pid);
        this.updateUtilization();
    }

    removeProcess(pid) {
        const index = this.processes.findIndex(id => id === pid);
        if (index !== -1) {
            this.processes.splice(index, 1);
            this.updateUtilization();
            return true;
        }
        return false;
    }

    updateUtilization() {
        let totalUsed = 0;
        this.processes.forEach(pid => {
            const p = getProcessByPid(pid);
            if (p) totalUsed += p.memorySize;
        });
        this.utilization = this.size > 0 ? (totalUsed / this.size * 100) : 0;
    }

    getUtilization() {
        return this.utilization;
    }
}

class MemoryAllocationSimulator {
    constructor() {
        this.partitions = [];
        this.tasks = [];
        this.alert_process = [];
        this.memory_size = 0;
        this.cpuBuffer = new CPUBuffer(500);
        this.canvas = document.getElementById('memory-canvas').getContext('2d');
        this.cpuCanvas = document.getElementById('cpu-buffer-canvas').getContext('2d');
        this.internalFragCanvas = document.getElementById('internal-frag-canvas').getContext('2d');
        this.externalFragCanvas = document.getElementById('external-frag-canvas').getContext('2d');
        this.task_list = document.getElementById('task-list');
        this.current_process_list = document.getElementById('current-process-list');
        this.log_text = document.getElementById('log-text');
        this.memory_size_var = document.getElementById('memory-size-var');
        this.partition_var = document.getElementById('partition-var');
        // REMOVED: Notification.requestPermission() from here
        this.init_events();
    }

    init_events() {
        document.getElementById('demo-button').addEventListener('click', () => this.demo_data());

        document.getElementById('update-button').addEventListener('click', () => {
            const partition_sizes_str = this.partition_var.value;
            const memory_size_str = this.memory_size_var.value;
            if (partition_sizes_str && memory_size_str) this.get_initial_memory_setup(partition_sizes_str, memory_size_str);
        });

        document.getElementById('reset-button').addEventListener('click', () => this.reset());

        document.getElementById('push-button').addEventListener('click', () => {
            const name = document.getElementById('entry-process-name').value;
            const memorySize = parseInt(document.getElementById('entry-memory-size').value);
            const burstTime = parseInt(document.getElementById('entry-burst-time').value);
            const priority = parseInt(document.getElementById('entry-priority').value);
            const arrivalTime = parseInt(document.getElementById('entry-arrival-time').value);
            if (name && memorySize > 0 && burstTime > 0) {
                this.push_task(name, memorySize, burstTime, priority, arrivalTime);
            }
            document.querySelectorAll('.process-input-card input').forEach(input => input.value = '');
        });

        // NOTIFICATION FIXED: Request permission on first Allocate click
        document.getElementById('allocate-button').addEventListener('click', () => {
            if ('Notification' in window && Notification.permission === 'default') {
                Notification.requestPermission();
            }
            const algorithm = document.getElementById('algorithm-select').value;
            this.allocate(algorithm);
        });

        this.current_process_list.addEventListener('click', (e) => {
            if (e.target.tagName === 'LI') {
                const pid = parseInt(e.target.textContent.match(/PID (\d+)/)[1]);
                this.alert_process = [pid];
                this.update_memory_view();
            }
        });

        this.current_process_list.addEventListener('dblclick', (e) => {
            if (e.target.tagName === 'LI') {
                const pid = parseInt(e.target.textContent.match(/PID (\d+)/)[1]);
                this.deallocate(pid);
            }
        });

        this.task_list.addEventListener('dblclick', (e) => {
            if (e.target.tagName === 'LI') {
                const pid = parseInt(e.target.textContent.match(/PID (\d+)/)[1]);
                const index = this.tasks.indexOf(pid);
                if (index !== -1) this.tasks.splice(index, 1);
                this.update_status_view();
            }
        });
    }

    demo_data() {
        this.memory_size = 280;
        this.partitions = [new Partition(100), new Partition(140), new Partition(40)];
        const demoProcesses = [
            {name: 'P1', memorySize: 60, burstTime: 10, priority: 1, arrivalTime: 0, offset: 0, partitionIndex: -1, status: 'new', allocated_size: 0, internal_frag: 0},
            {name: 'P2', memorySize: 80, burstTime: 5, priority: 2, arrivalTime: 1, offset: 0, partitionIndex: -1, status: 'new', allocated_size: 0, internal_frag: 0},
            {name: 'P3', memorySize: 20, burstTime: 3, priority: 3, arrivalTime: 2, offset: 0, partitionIndex: -1, status: 'new', allocated_size: 0, internal_frag: 0}
        ];
        this.tasks = [];
        demoProcesses.forEach(p => this.tasks.push(addProcess(p)));
        this.memory_size_var.value = this.memory_size;
        this.partition_var.value = '100 140 40';
        this.log('Demo: Allocate P1(60) to 100Kb (40Kb waste), P2(80) to 140Kb (60Kb waste), P3(20) to 40Kb (20Kb waste).');
        this.update_memory_view();
        this.update_status_view();
        this.update_fragmentation_view();
    }

    get_initial_memory_setup(partition_sizes_str, memory_size_str) {
        const sizes = partition_sizes_str.split(' ').map(Number).filter(n => n > 0);
        const user_memory_size = parseInt(memory_size_str);
        if (sizes.length === 0 || user_memory_size <= 0 || isNaN(user_memory_size)) {
            alert('Invalid memory or partition sizes.');
            return;
        }
        const total_partition_size = sizes.reduce((a, b) => a + b, 0);
        if (total_partition_size > user_memory_size) {
            alert('Total partition size exceeds memory size.');
            return;
        }
        this.partitions = sizes.map(size => new Partition(size));
        this.memory_size = user_memory_size;
        this.memory_size_var.value = this.memory_size;
        this.partition_var.value = partition_sizes_str;
        this.log('Memory configuration updated.');
        this.update_memory_view();
        this.update_fragmentation_view();
    }

    push_task(name, memorySize, burstTime, priority, arrivalTime) {
        const process = {
            name, memorySize, burstTime, priority,
            arrivalTime: arrivalTime || 0,
            offset: 0, allocated_size: 0, internal_frag: 0,
            partitionIndex: -1, status: 'new'
        };
        const pid = addProcess(process);
        this.tasks.push(pid);
        this.log(`[info] Task ${name} (PID ${pid}) pushed.`);
        this.update_status_view();
    }

    update_memory_view() {
        this.canvas.clearRect(0, 0, 200, 400);
        const width = 50, gap = 5;
        let y = 20;
        const vis_height = 360;
        for (const partition of this.partitions) {
            const height = (partition.size / this.memory_size) * vis_height;
            this.canvas.fillStyle = 'lightblue';
            this.canvas.fillRect(50, y, width, height);
            this.canvas.strokeStyle = 'black';
            this.canvas.strokeRect(50, y, width, height);
            this.canvas.fillStyle = 'black';
            this.canvas.textAlign = 'center';
            this.canvas.fillText(`${partition.size}Kb`, 75, y + height / 2);

            for (const pid of partition.processes) {
                const p = getProcessByPid(pid);
                if (p) {
                    const p_y = y + (p.offset / partition.size) * height;
                    const p_height = (p.memorySize / partition.size) * height;
                    this.canvas.fillStyle = this.alert_process.includes(p.pid) ? 'red' : 'lightgreen';
                    this.canvas.fillRect(50, p_y, width, p_height);
                    this.canvas.strokeRect(50, p_y, width, p_height);
                    this.canvas.fillStyle = 'black';
                    this.canvas.fillText(`${p.memorySize}Kb`, 75, p_y + p_height / 2);
                }
            }
            y += height + gap;
        }
        this.alert_process = [];
        this.update_fragmentation_view();
    }

    update_status_view() {
        this.task_list.innerHTML = '';
        this.tasks.forEach(pid => {
            const p = getProcessByPid(pid);
            if (p) {
                const li = document.createElement('li');
                li.textContent = `Task: ${p.name} (PID ${p.pid}) (${p.memorySize} Kb)`;
                this.task_list.appendChild(li);
            }
        });

        this.current_process_list.innerHTML = '';
        getProcesses().filter(p => p.partitionIndex >= 0).forEach(p => {
            const li = document.createElement('li');
            li.textContent = `Process ${p.name} (PID ${p.pid}) : ${p.memorySize}Kb (Waste: ${p.internal_frag}Kb)`;
            this.current_process_list.appendChild(li);
        });
    }

    deallocate(pid) {
        for (const partition of this.partitions) {
            if (partition.deallocate(pid)) {
                this.log(`Process PID ${pid} deallocated.`);
                this.update_memory_view();
                this.update_status_view();
                this.cpuBuffer.removeProcess(pid);
                this.checkUtilization();
                return;
            }
        }
    }

    allocate(algorithm) {
        if (this.tasks.length === 0) return;
        const process_pid = this.tasks.shift();
        const process = getProcessByPid(process_pid);
        let block_index = null;
        if (algorithm === 'First Fit') block_index = firstFit(this.partitions, process.memorySize);
        else if (algorithm === 'Best Fit') block_index = bestFit(this.partitions, process.memorySize);
        else if (algorithm === 'Worst Fit') block_index = worstFit(this.partitions, process.memorySize);

        if (block_index !== null) {
            process.partitionIndex = block_index;
            process.status = 'ready';
            if (this.partitions[block_index].allocate(process)) {
                this.cpuBuffer.addProcess(process);
                this.log(`[info] ${process.name} (PID ${process.pid}) to ${this.partitions[block_index].size}Kb partition (${process.internal_frag}Kb internal waste)`);
                this.checkUtilization();
            } else {
                this.log('[error] Allocation failed.');
            }
        } else {
            this.log('[error] No suitable partition.');
            this.tasks.unshift(process_pid);
        }
        this.update_memory_view();
        this.update_status_view();
    }

    checkUtilization() {
        const util = this.cpuBuffer.getUtilization();
        document.getElementById('cpu-utilization').textContent = `Utilization: ${util.toFixed(2)}%`;
        this.updateCpuView();

        // NOTIFICATION: Works after permission granted
        if (util > 70) {
            if (Notification.permission === 'granted') {
                new Notification('High CPU Utilization', {
                    body: `CPU buffer utilization is ${util.toFixed(2)}% > 70%`
                });
            } else if (Notification.permission === 'denied') {
                alert(`High CPU Utilization: ${util.toFixed(2)}% (Notifications blocked)`);
            }
        }

        if (util > 80) {
            let allProcesses = getProcesses().filter(p => p.status === 'ready');
            if (allProcesses.length > 0) {
                allProcesses.sort((a, b) => b.priority - a.priority);
                const toRemove = allProcesses[0];
                toRemove.status = 'terminated';
                updateProcess(toRemove);
                this.deallocate(toRemove.pid);
                this.log(`[auto-kill] Removed low priority process ${toRemove.name} (PID ${toRemove.pid}) due to high utilization >80%.`);
            }
        }
    }

    updateCpuView() {
        const util = this.cpuBuffer.getUtilization();
        const idle = 100 - util;
        this.cpuCanvas.clearRect(0, 0, 150, 150);
        const centerX = 75, centerY = 75, radius = 60;
        let startAngle = 0;
        let angle = (util / 100) * 2 * Math.PI;
        this.cpuCanvas.beginPath();
        this.cpuCanvas.moveTo(centerX, centerY);
        this.cpuCanvas.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        this.cpuCanvas.fillStyle = 'lightgreen';
        this.cpuCanvas.fill();
        startAngle += angle;
        angle = (idle / 100) * 2 * Math.PI;
        this.cpuCanvas.beginPath();
        this.cpuCanvas.moveTo(centerX, centerY);
        this.cpuCanvas.arc(centerX, centerY, radius, startAngle, startAngle + angle);
        this.cpuCanvas.fillStyle = 'lightgray';
        this.cpuCanvas.fill();
    }

    update_fragmentation_view() {
        let totalMemory = this.memory_size;
        let totalUsed = 0;
        let totalInternalWaste = 0;
        let totalFree = 0;
        let largestContiguousFree = 0;

        this.partitions.forEach(p => {
            let usedInPart = 0;
            p.processes.forEach(pid => {
                const proc = getProcessByPid(pid);
                if (proc) {
                    usedInPart += proc.memorySize;
                    totalUsed += proc.memorySize;
                    totalInternalWaste += proc.internal_frag;
                }
            });
            const freeInPart = p.size - usedInPart;
            totalFree += freeInPart;
            largestContiguousFree = Math.max(largestContiguousFree, p.max_empty_size);
        });

        const internalFragPercent = totalMemory > 0 ? ((totalInternalWaste / totalMemory) * 100).toFixed(2) : '0.00';
        const externalFrag = totalFree - largestContiguousFree;
        const externalFragPercent = totalMemory > 0 ? ((externalFrag / totalMemory) * 100).toFixed(2) : '0.00';

        document.getElementById('internal-frag-percent').textContent = `Internal Fragmentation: ${internalFragPercent}%`;
        document.getElementById('external-frag-percent').textContent = `External Fragmentation: ${externalFragPercent}%`;

        // ---------- INTERNAL PIE ----------
        const intCtx = this.internalFragCanvas;
        const intCX = 75, intCY = 75, intR = 30;
        intCtx.clearRect(0, 0, 150, 150);

        const usedAngle = (totalUsed / totalMemory) * 2 * Math.PI;
        const wasteAngle = (totalInternalWaste / totalMemory) * 2 * Math.PI;

        intCtx.beginPath(); intCtx.moveTo(intCX, intCY);
        intCtx.arc(intCX, intCY, intR, 0, usedAngle);
        intCtx.fillStyle = 'lightgreen'; intCtx.fill();

        intCtx.beginPath(); intCtx.moveTo(intCX, intCY);
        intCtx.arc(intCX, intCY, intR, usedAngle, usedAngle + wasteAngle);
        intCtx.fillStyle = 'red'; intCtx.fill();

        intCtx.fillStyle = 'black';
        intCtx.font = '12px Arial';
        intCtx.textAlign = 'center';
        intCtx.fillText(`${((totalUsed / totalMemory) * 100).toFixed(1)}% Used`, intCX, intCY + intR + 20);
        intCtx.fillText(`${internalFragPercent}% Waste`, intCX, intCY + intR + 35);

        // ---------- EXTERNAL PIE ----------
        const extCtx = this.externalFragCanvas;
        const extCX = 75, extCY = 75, extR = 30;
        extCtx.clearRect(0, 0, 150, 150);

        const usableAngle = (largestContiguousFree / totalMemory) * 2 * Math.PI;
        const fragAngle   = (externalFrag / totalMemory) * 2 * Math.PI;

        extCtx.beginPath(); extCtx.moveTo(extCX, extCY);
        extCtx.arc(extCX, extCY, extR, 0, usableAngle);
        extCtx.fillStyle = 'lightblue'; extCtx.fill();

        extCtx.beginPath(); extCtx.moveTo(extCX, extCY);
        extCtx.arc(extCX, extCY, extR, usableAngle, usableAngle + fragAngle);
        extCtx.fillStyle = 'red'; extCtx.fill();

        extCtx.fillStyle = 'black';
        extCtx.font = '12px Arial';
        extCtx.textAlign = 'center';
        extCtx.fillText(`${((largestContiguousFree / totalMemory) * 100).toFixed(1)}% Usable Free`, extCX, extCY + extR + 20);
        extCtx.fillText(`${externalFragPercent}% Fragmented`, extCX, extCY + extR + 35);
    }

    reset() {
        localStorage.clear();
        this.tasks = [];
        this.partitions.forEach(p => p.reset());
        this.cpuBuffer.processes = [];
        this.cpuBuffer.updateUtilization();
        this.memory_size_var.value = '';
        this.partition_var.value = '';
        this.log('Simulator reset.');
        this.update_memory_view();
        this.update_status_view();
        this.update_fragmentation_view();
    }

    log(message) {
        this.log_text.value += `${message}\n`;
        this.log_text.scrollTop = this.log_text.scrollHeight;
    }
}

const simulator = new MemoryAllocationSimulator();